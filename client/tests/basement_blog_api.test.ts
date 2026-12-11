import { afterEach, describe, expect, test } from 'bun:test'
import { articlePayload, blogRequest, feedToArticle, type BlogFeed } from '../src/components/basement/basement_blog_api'
import { markdownImport } from '../src/components/basement/basement_blog_import'
import { ACCOUNT_ROW, FEATURE_START, moveArcadeSelection, TERMINAL_ROW } from '../src/components/basement/basement_arcade_catalog'

const feed: BlogFeed = { id: 37, alias: 'old-link', title: '旧文章', summary: '摘要', hashtags: [{ name: '技术' }, { name: '设计' }], createdAt: '2026-12-01T10:00:00Z' }
const originalFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = originalFetch })

describe('new front end / existing Rin API mapping', () => {
  test('uses stable file identities while preserving the original alias and tags', () => {
    const post = feedToArticle(feed)
    expect(post.slug).toBe('feed-37')
    expect(post.remoteAlias).toBe('old-link')
    expect(post.tags).toEqual(['技术', '设计'])
    expect(post.content).toBeUndefined()
    expect(post.body).toEqual([])
  })
  test('does not expose cached list metadata as a published draft', () => {
    expect(feedToArticle(feed, 'draft').draft).toBe(true)
    expect(feedToArticle(feed, 'unlisted').listed).toBe(false)
    expect(feedToArticle({ ...feed, draft: 1, listed: 0, content: '# 正文' }).content).toBe('# 正文')
  })
  test('preserves Markdown exactly and defaults new content to a private draft', () => {
    const post = feedToArticle({ ...feed, content: '```ts\na()\n```\n\n![图](/img.png)' })
    const payload = articlePayload({ ...post, draft: undefined })
    expect(payload.content).toBe(post.content!)
    expect(payload.alias).toBe('old-link')
    expect(payload.draft).toBe(true)
    expect(payload.tags).toEqual(['技术', '设计'])
    expect(articlePayload({ ...post, draft: false, listed: false }).listed).toBe(false)
  })
  test('sends admin writes with the existing bearer header, never URL credentials', async () => {
    let received = { url: '', method: '', token: '', body: '' }
    globalThis.fetch = (async (url, init) => {
      received = { url: String(url), method: init?.method ?? '', token: (init?.headers as Record<string, string>).Authorization, body: String(init?.body) }
      return new Response('{"insertedId":40}', { status: 200 })
    }) as typeof fetch
    const result = await blogRequest<{ insertedId: number }>('http://localhost:3001/', '/feed/', 'fake-session', { method: 'POST', body: { title: '中文', draft: true } })
    expect(result.insertedId).toBe(40)
    expect(received.url).toBe('http://localhost:3001/feed/')
    expect(received.token).toBe('Bearer fake-session')
    expect(JSON.parse(received.body).draft).toBe(true)
  })
  test('does not send Bearer undefined for a public reader', async () => {
    globalThis.fetch = (async (_url, init) => {
      expect((init?.headers as Record<string, string>).Authorization).toBeUndefined()
      return new Response('{"data":[],"hasNext":false}', { status: 200 })
    }) as typeof fetch
    expect(await blogRequest('http://localhost:3001', '/feed/')).toEqual({ data: [], hasNext: false })
  })
  test('surfaces forbidden and failed responses rather than pretending to save locally', async () => {
    globalThis.fetch = (async () => new Response('Permission denied', { status: 403 })) as typeof fetch
    await expect(blogRequest('http://localhost:3001', '/feed/')).rejects.toThrow('权限不足')
    globalThis.fetch = (async () => new Response('Error', { status: 500 })) as typeof fetch
    await expect(blogRequest('http://localhost:3001', '/feed/')).rejects.toThrow('500')
  })
})

describe('Markdown file import stays in the editor until an explicit save', () => {
  test('retains code blocks, whitespace and images; reads an optional H1', () => {
    expect(markdownImport('note.md', '\uFEFF# 中文标题\r\n\r\n```js\r\nconst n = 1\r\n```\r\n')).toEqual({ title: '中文标题', content: '# 中文标题\n\n```js\nconst n = 1\n```\n' })
    expect(markdownImport('无标题.markdown', '正文').title).toBe('无标题')
  })
  test('rejects binary, empty, non-Markdown and excessively long files', () => {
    expect(() => markdownImport('a.exe', '# text')).toThrow()
    expect(() => markdownImport('a.md', '\0binary')).toThrow()
    expect(() => markdownImport('a.md', '   ')).toThrow()
    expect(() => markdownImport('a.md', 'a'.repeat(512001))).toThrow()
  })
})

test('the screen account slot is reachable using both keyboard tab and joystick', () => {
  expect(moveArcadeSelection({ row: ACCOUNT_ROW - 1, source: false }, 'next').row).toBe(ACCOUNT_ROW)
  expect(moveArcadeSelection({ row: FEATURE_START, source: false }, 'down').row).toBe(ACCOUNT_ROW)
  expect(moveArcadeSelection({ row: TERMINAL_ROW, source: false }, 'up').row).toBe(ACCOUNT_ROW)
  expect(moveArcadeSelection({ row: ACCOUNT_ROW, source: false }, 'down').row).toBe(TERMINAL_ROW)
})
