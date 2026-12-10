import { and, eq, sql } from "drizzle-orm";
import Elysia, { t } from "elysia";
import type { DB } from "../_worker";
import { feedHashtags, hashtags } from "../db/schema";
import { getDB } from "../utils/di";
import { setup } from "../setup";
import { PublicCache } from '../utils/cache';

export function TagService() {
    const db: DB = getDB();
    return new Elysia({ aot: false })
        .use(setup())
        .group('/tag', (group) =>
            group
                .get('/', async () => {
                    const tag_list = await db.query.hashtags.findMany({
                        with: {
                            feeds: {
                                columns: { feedId: true }
                            }
                        }
                    });
                    return tag_list.map((tag) => {
                        return {
                            ...tag,
                            feeds: tag.feeds.length
                        }
                    })
                })
                .post('/', async ({ admin, set, body: { name } }) => {
                    if (!admin) { set.status = 403; return 'Permission denied'; }
                    const normalized = name.trim();
                    if (!normalized || normalized.length > 40 || /[\u0000-\u001f#]/.test(normalized)) {
                        set.status = 400; return 'Invalid category name';
                    }
                    // One SQLite statement also prevents two concurrent admin
                    // requests from creating the same empty category.
                    const [created] = await db.all<{ id: number; name: string }>(sql`
                        INSERT INTO hashtags (name) SELECT ${normalized}
                        WHERE NOT EXISTS (SELECT 1 FROM hashtags WHERE name = ${normalized})
                        RETURNING id, name
                    `);
                    if (!created) { set.status = 409; return 'Category already exists'; }
                    return { ...created, feeds: 0 };
                }, { body: t.Object({ name: t.String({ minLength: 1, maxLength: 80 }) }) })
                .delete('/:name', async ({ admin, set, params: { name: id } }) => {
                    if (!admin) { set.status = 403; return 'Permission denied'; }
                    if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) { set.status = 400; return 'Invalid category ID'; }
                    const existing = await db.query.hashtags.findFirst({ where: eq(hashtags.id, Number(id)) });
                    if (!existing) { set.status = 404; return 'Not found'; }
                    // D1 batch is transactional. Only links and the category are
                    // removed; feeds/content are intentionally never deleted.
                    await db.batch([
                        db.delete(feedHashtags).where(eq(feedHashtags.hashtagId, existing.id)),
                        db.delete(hashtags).where(eq(hashtags.id, existing.id))
                    ]);
                    const cache = PublicCache();
                    await cache.all();
                    await cache.deletePrefix('feed_');
                    await cache.deletePrefix('feeds_');
                    await cache.deletePrefix('search_');
                    return { deletedId: existing.id };
                })
                .get('/:name', async ({ admin, set, params: { name } }) => {
                    const nameDecoded = decodeURI(name)
                    const tag = await db.query.hashtags.findFirst({
                        where: eq(hashtags.name, nameDecoded),
                        with: {
                            feeds: {
                                with: {
                                    feed: {
                                        columns: {
                                            id: true, title: true, summary: true, content: true, createdAt: true, updatedAt: true,
                                            draft: false,
                                            listed: false
                                        },
                                        with: {
                                            user: {
                                                columns: { id: true, username: true, avatar: true }
                                            },
                                            hashtags: {
                                                columns: {},
                                                with: {
                                                    hashtag: {
                                                        columns: { id: true, name: true }
                                                    }
                                                }
                                            }
                                        },
                                        where: (feeds: any) => admin ? undefined : and(eq(feeds.draft, 0), eq(feeds.listed, 1)),
                                    } as any
                                }
                            }
                        }
                    });
                    const tagFeeds = tag?.feeds.map((tag: any) => {
                        if (!tag.feed) {
                            return null;
                        }
                        return {
                            ...tag.feed,
                            hashtags: tag.feed.hashtags.map((tag: any) => tag.hashtag)
                        }
                    }).filter((feed: any) => feed !== null);
                    if (!tag) {
                        set.status = 404;
                        return 'Not found';
                    }
                    return {
                        ...tag,
                        feeds: tagFeeds
                    };
                })
        );
}


export async function bindTagToPost(db: DB, feedId: number, tags: string[]) {
    await db.delete(feedHashtags).where(
        eq(feedHashtags.feedId, feedId));
    for (const tag of tags) {
        const tagId = await getTagIdOrCreate(db, tag);
        await db.insert(feedHashtags).values({
            feedId: feedId,
            hashtagId: tagId
        });
    }
}

async function getTagByName(db: DB, name: string) {
    return await db.query.hashtags.findFirst({ where: eq(hashtags.name, name) });
}

async function getTagIdOrCreate(db: DB, name: string) {
    const tag = await getTagByName(db, name)
    if (tag) {
        return tag.id;
    } else {
        const result = await db.insert(hashtags).values({
            name
        }).returning({ insertedId: hashtags.id });
        if (result.length === 0) {
            throw new Error('Failed to insert');
        } else {
            return result[0].insertedId;
        }
    }
}
