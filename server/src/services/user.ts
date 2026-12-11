import { eq } from "drizzle-orm";
import Elysia from "elysia";
import { getEnv } from "../utils/di";
import { oauthOrigin } from "../utils/oauth_origin";
import type { DB } from "../_worker";
import { users } from "../db/schema";
import { setup } from "../setup";
import { getDB } from "../utils/di";
import { githubCallbackQuerySchema } from "./userSchema";

interface GitHubUser {
    id?: number;
    login?: string;
    name?: string | null;
    avatar_url?: string;
}

export function UserService() {
    const db: DB = getDB();
    const frontend = getEnv().FRONTEND_URL;
    return new Elysia({ aot: false })
        .use(setup())
        .group('/user', (group) =>
            group
                .get("/github", ({ oauth2, set, request, headers: { referer }, cookie: { redirect_to } }) => {
                    const origin = oauthOrigin(new URL(request.url).searchParams.get('return_to') || referer, frontend);
                    if (!origin) { set.status = 403; return 'Frontend origin not allowed'; }
                    redirect_to.set({ value: origin, httpOnly: true, sameSite: 'lax', secure: new URL(request.url).protocol === 'https:', path: '/', maxAge: 600 });
                    return oauth2.redirect("GitHub", { scopes: ["read:user"] })
                })
                .get("/github/callback", async ({ jwt, oauth2, set, store, cookie: { token, redirect_to } }) => {
                    const redirect_host = oauthOrigin(redirect_to.value, frontend);
                    if (!redirect_host) { set.status = 403; return 'Frontend origin not allowed'; }
                    const gh_token = await oauth2.authorize("GitHub");
                    // request https://api.github.com/user for user info
                    const response = await fetch("https://api.github.com/user", {
                        headers: {
                            Authorization: `Bearer ${gh_token.accessToken}`,
                            Accept: "application/json",
                            "User-Agent": "elysia"
                        },
                    });
                    if (!response.ok) {
                        throw new Error(`GitHub user request failed with status ${response.status}`);
                    }
                    const user = await response.json() as GitHubUser;
                    if (!user.id || !user.login || !user.avatar_url) {
                        throw new Error('GitHub user response is missing required fields');
                    }
                    const profile: {
                        openid: string;
                        username: string;
                        avatar: string;
                        permission: number | null;
                    } = {
                        openid: String(user.id),
                        username: user.name || user.login,
                        avatar: user.avatar_url,
                        permission: 0
                    };
                    await db.query.users.findFirst({ where: eq(users.openid, profile.openid) })
                        .then(async (user) => {
                            if (user) {
                                profile.permission = user.permission
                                await db.update(users).set(profile).where(eq(users.id, user.id));
                                token.set({
                                    value: await jwt.sign({ id: user.id }),
                                    expires: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
                                    path: '/',
                                })
                            } else {
                                // if no user exists, set permission to 1
                                // store.anyUser is a global state to cache the existence of any user
                                if (!await store.anyUser(db)) {
                                    const realTimeCheck = (await db.query.users.findMany())?.length > 0
                                    if (!realTimeCheck) {
                                        profile.permission = 1
                                        store.anyUser = async (_: DB) => true
                                    }
                                }
                                const result = await db.insert(users).values(profile).returning({ insertedId: users.id });
                                if (!result || result.length === 0) {
                                    throw new Error('Failed to register');
                                } else {
                                    token.set({
                                        value: await jwt.sign({ id: result[0].insertedId }),
                                        expires: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
                                        path: '/',
                                    })
                                }
                            }
                        });
                    const redirect_url = `${redirect_host}/callback#token=${encodeURIComponent(String(token.value))}`;
                    redirect_to.remove();
                    set.headers['Cache-Control'] = 'no-store';
                    set.headers['Referrer-Policy'] = 'no-referrer';
                    set.headers['Content-Type'] = 'text/html'
                    set.redirect = redirect_url
                }, {
                    query: githubCallbackQuerySchema
                })
                .get('/profile', async ({ set, uid }) => {
                    if (!uid) {
                        set.status = 403
                        return 'Permission denied'
                    }
                    const uid_num = Number(uid)
                    const user = await db.query.users.findFirst({ where: eq(users.id, uid_num) })
                    if (!user) {
                        set.status = 404
                        return 'User not found'
                    }
                    return {
                        id: user.id,
                        username: user.username,
                        avatar: user.avatar,
                        permission: user.permission === 1,
                        createdAt: user.createdAt,
                        updatedAt: user.updatedAt,
                    }
                })
        )
}
