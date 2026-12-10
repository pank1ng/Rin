import 'reflect-metadata'
import { afterAll, describe, expect, test } from 'bun:test'
import { Database } from 'bun:sqlite'
import { drizzle } from 'drizzle-orm/d1'
import Container from 'typedi'
import * as schema from '../src/db/schema'
import { TagService } from '../src/services/tag'
import { FeedService } from '../src/services/feed'
import { UserService } from '../src/services/user'
import { StorageService } from '../src/services/storage'
import { oauthOrigin } from '../src/utils/oauth_origin'
import { SignJWT } from 'jose'
import { CacheImpl } from '../src/utils/cache'

// In-memory SQLite implementing only the D1 prepared-statement API used by
// Drizzle. This runs the real Elysia routes and SQL; no production connection.
const sqlite = new Database(':memory:')
sqlite.exec(`
 CREATE TABLE hashtags(id INTEGER PRIMARY KEY, name TEXT NOT NULL, created_at INTEGER DEFAULT (unixepoch()) NOT NULL, updated_at INTEGER DEFAULT (unixepoch()) NOT NULL);
 CREATE TABLE users(id INTEGER PRIMARY KEY, username TEXT NOT NULL, openid TEXT NOT NULL, avatar TEXT, permission INTEGER, created_at INTEGER DEFAULT (unixepoch()), updated_at INTEGER DEFAULT (unixepoch()));
 INSERT INTO users(id,username,openid,permission) VALUES(1,'Admin','one',1),(2,'Reader','two',0);
 CREATE TABLE feeds(id INTEGER PRIMARY KEY, alias TEXT, title TEXT, summary TEXT DEFAULT '', content TEXT NOT NULL, listed INTEGER DEFAULT 1, draft INTEGER DEFAULT 0, top INTEGER DEFAULT 0, uid INTEGER DEFAULT 1, created_at INTEGER DEFAULT (unixepoch()), updated_at INTEGER DEFAULT (unixepoch()));
 CREATE TABLE feed_hashtags(feed_id INTEGER NOT NULL REFERENCES feeds(id), hashtag_id INTEGER NOT NULL REFERENCES hashtags(id), created_at INTEGER DEFAULT (unixepoch()), updated_at INTEGER DEFAULT (unixepoch()));
 INSERT INTO feeds(id,content) VALUES(9,'Original Markdown is untouched');
 INSERT INTO feeds(id,alias,title,content,draft,listed) VALUES(10,'private','Secret','PRIVATE CONTENT',1,0),(11,'shared-alias','Unlisted','SHARED CONTENT',0,0);
 PRAGMA foreign_keys=ON;
`)
let failBatch = false
class Statement {
  constructor(public query: string, public values: unknown[] = []) {}
  bind(...values: unknown[]) { return new Statement(this.query, values) }
  async all() {
    const rows = sqlite.query(this.query).all(...this.values as [])
    return { results: rows, success: true, meta: {} }
  }
  async raw() { return sqlite.query(this.query).values(...this.values as []) }
  async run() {
    sqlite.query(this.query).run(...this.values as [])
    return { success: true, results: [], meta: {} }
  }
}
const d1 = {
  prepare(query: string) { return new Statement(query) },
  async batch(statements: Statement[]) {
    sqlite.exec('BEGIN')
    try {
      const results = []
      for (const [index, statement] of statements.entries()) {
        results.push(await statement.all())
        if (failBatch && index === 0) throw new Error('Injected batch failure')
      }
      sqlite.exec('COMMIT'); return results
    } catch (error) { sqlite.exec('ROLLBACK'); throw error }
  }
}
const cacheDeletes: string[] = []
const db = drizzle(d1 as unknown as D1Database, { schema })
Container.set('db', db)
Container.set('env', { RIN_GITHUB_CLIENT_ID: 'fake-client', RIN_GITHUB_CLIENT_SECRET: 'fake-secret', JWT_SECRET: 'fake-jwt-secret', FRONTEND_URL: 'https://blog.test', S3_ENDPOINT: 'https://storage.test', S3_ACCESS_HOST: 'https://images.test', S3_BUCKET: 'test', S3_REGION: 'auto', S3_CACHE_FOLDER: 'cache', S3_ACCESS_KEY_ID: 'fake', S3_SECRET_ACCESS_KEY: 'fake' })
Container.set('cache', { all: async () => new Map(), deletePrefix: async (prefix: string) => { cacheDeletes.push(prefix) } })
const app = TagService()
const key = new TextEncoder().encode('fake-jwt-secret')
async function signedToken(id: number, expired = false) {
  return new SignJWT({ id }).setProtectedHeader({ alg: 'HS256' }).setExpirationTime(expired ? Math.floor(Date.now() / 1000) - 30 : '1h').sign(key)
}
async function request(method: string, path: string, body?: unknown, admin = true) {
  // Exercise real signature verification and database-derived permissions.
  const headers: Record<string, string> = { authorization: 'Bearer ' + await signedToken(admin ? 1 : 2) }
  if (body) headers['Content-Type'] = 'application/json'
  return app.handle(new Request('http://localhost/tag' + path, { method, headers, body: body ? JSON.stringify(body) : undefined }))
}
afterAll(() => { sqlite.close(); Container.reset() })
describe('category API / real SQL in local memory', () => {
  test('rejects guest and non-admin mutation before writing the database', async () => {
    expect((await request('POST', '/', { name: 'forbidden' }, false)).status).toBe(403)
    expect((await request('DELETE', '/1', undefined, false)).status).toBe(403)
    const guest = await app.handle(new Request('http://localhost/tag/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"name":"guest"}' }))
    expect(guest.status).toBe(403)
    expect(sqlite.query('SELECT * FROM hashtags').all().length).toBe(0)
  })
  test('creates persistent empty categories, trims names and rejects duplicates', async () => {
    const response = await request('POST', '/', { name: '  技术  ' })
    expect(response.status).toBe(200)
    const data = await response.json() as { id: number; name: string; feeds: number }
    expect(data.name).toBe('技术'); expect(data.feeds).toBe(0)
    expect((await request('POST', '/', { name: '技术' })).status).toBe(409)
    expect(sqlite.query('SELECT name FROM hashtags').all()).toEqual([{ name: '技术' }])
    expect((await request('GET', '/')).status).toBe(200)
  })
  test('validates names and delete IDs', async () => {
    for (const name of ['   ', 'x#y', 'x\u0001y', 'a'.repeat(41)]) expect((await request('POST', '/', { name })).status).toBe(400)
    expect((await request('DELETE', '/not-an-id')).status).toBe(400)
    expect((await request('DELETE', '/100')).status).toBe(404)
  })
  test('transaction rollback retains both the category and its relation on failure', async () => {
    sqlite.exec('INSERT INTO feed_hashtags(feed_id,hashtag_id) VALUES(9,1)')
    failBatch = true
    expect((await request('DELETE', '/1')).status).toBe(500)
    failBatch = false
    expect(sqlite.query('SELECT * FROM feed_hashtags').all().length).toBe(1)
    expect(sqlite.query('SELECT * FROM hashtags').all().length).toBe(1)
  })
  test('deletes only the category and links, preserving all articles and clearing caches', async () => {
    expect((await request('DELETE', '/1')).status).toBe(200)
    expect(sqlite.query('SELECT * FROM hashtags').all()).toEqual([])
    expect(sqlite.query('SELECT * FROM feed_hashtags').all()).toEqual([])
    expect(sqlite.query('SELECT content FROM feeds WHERE id=9').get()).toEqual({ content: 'Original Markdown is untouched' })
    expect(cacheDeletes).toEqual(['feed_', 'feeds_', 'search_'])
  })
})

describe('production authentication and private detail regression', () => {
  test('rejects fabricated and expired JWTs even under NODE_ENV=test', async () => {
    for (const token of [JSON.stringify({ uid: 1, admin: true }), await signedToken(1, true), await new SignJWT({ id: 1 }).setProtectedHeader({ alg: 'HS256' }).sign(new TextEncoder().encode('wrong-secret'))]) {
      const res = await app.handle(new Request('http://localhost/tag/', { method: 'POST', headers: { authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'forged' }) }))
      expect(res.status).toBe(403)
    }
  })
  test('private detail never reads or writes the public cache; visibility changes take effect immediately', async () => {
    let publicAccess = 0
    Container.set('cache', { get: async () => { publicAccess++; throw new Error('Detail cannot use public cache') }, set: async () => { publicAccess++; throw new Error('Detail cannot use public cache') }, getOrSet: async () => { publicAccess++; throw new Error('Detail cannot use public cache') } })
    Container.set('client.config', { getOrDefault: async () => false })
    const feed = FeedService()
    const get = async (id: string, token?: string) => feed.handle(new Request('http://localhost/feed/' + id, { headers: token ? { authorization: 'Bearer ' + token } : {} }))
    expect((await get('10')).status).toBe(403)
    expect((await get('private', await signedToken(2))).status).toBe(403)
    const admin = await get('10', await signedToken(1))
    expect(admin.status).toBe(200); expect(admin.headers.get('cache-control')).toBe('private, no-store')
    expect(((await admin.json()) as { content: string }).content).toBe('PRIVATE CONTENT')
    expect((await get('shared-alias')).status).toBe(200)
    expect((await get('11')).status).toBe(200)
    sqlite.exec('UPDATE feeds SET draft=1 WHERE id=11')
    expect((await get('shared-alias')).status).toBe(403)
    expect((await get('10suffix')).status).toBe(404)
    expect(publicAccess).toBe(0)
  })
  test('OAuth return destination is limited to configured origin, including tampered cookies', async () => {
    expect(oauthOrigin('https://blog.test/any/path', 'https://blog.test')).toBe('https://blog.test')
    for (const target of ['https://evil.test', 'https://blog.test.evil.test', 'https://user:pw@blog.test', 'null', 'javascript:alert(1)', 'https://blog.test:8443']) expect(oauthOrigin(target, 'https://blog.test')).toBeNull()
    const user = UserService()
    expect((await user.handle(new Request('http://localhost/user/github?return_to=https://evil.test'))).status).toBe(403)
    expect((await user.handle(new Request('http://localhost/user/github/callback?code=x&state=x', { headers: { cookie: 'redirect_to=https://evil.test' } }))).status).toBe(403)
    const allowed = await user.handle(new Request('http://localhost/user/github?return_to=https://blog.test'))
    expect(allowed.status).toBe(302)
    expect(allowed.headers.get('location')).toContain('github.com')
  })
})

test('upload endpoint requires admin and validates image type/size before storage I/O', async () => {
  const app = StorageService()
  const send = async (id?: number, type = 'image/png', size = 1) => {
    const form = new FormData(); form.set('key', 'test.png'); form.set('file', new File([new Uint8Array(size)], type === 'text/html' ? 'test.html' : 'test.png', { type }))
    return app.handle(new Request('http://localhost/storage/', { method: 'POST', headers: id ? { authorization: 'Bearer ' + await signedToken(id) } : {}, body: form }))
  }
  expect((await send()).status).toBe(401)
  expect((await send(2)).status).toBe(403)
  const wrong = await send(1, 'text/html'); expect(wrong.status).toBe(400); expect(await wrong.text()).toContain('Unsupported image')
  const large = await send(1, 'image/png', 5 * 1024 * 1024 + 1); expect(large.status).toBe(400); expect(await large.text()).toContain('exceeds 5 MB')
})

test('legacy private detail entries are not reloaded or re-persisted in the public cache', async () => {
  const original = globalThis.fetch
  let body = ''
  try {
    globalThis.fetch = (async () => new Response(JSON.stringify({ feed_10: { content: 'old private detail' }, feeds_normal_0_20: { data: [] } }))) as typeof fetch
    const cache = new CacheImpl()
    cache.s3.send = (async (command: { input: { Body: string } }) => { body = command.input.Body; return {} }) as typeof cache.s3.send
    await cache.load()
    expect(cache.cache.has('feed_10')).toBe(false)
    expect(cache.cache.has('feeds_normal_0_20')).toBe(true)
    await cache.set('feed_new', { content: 'must not persist' })
    expect(cache.cache.has('feed_new')).toBe(false)
    cache.cache.set('feed_injected', { content: 'also filtered at serialization' })
    await cache.save()
    expect(body).not.toContain('feed_injected')
    expect(body).toContain('feeds_normal_0_20')
  } finally { globalThis.fetch = original }
})
