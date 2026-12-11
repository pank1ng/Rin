import type { BasementArticle } from './basement_blog_content'

export type BlogFeed = {
  id: number; alias?: string | null; title: string | null; summary: string; content?: string
  hashtags: { name: string }[]; createdAt: string | Date; draft?: number; listed?: number
}

export function feedToArticle(feed: BlogFeed, type = 'normal'): BasementArticle {
  const date = new Date(feed.createdAt)
  const tags = feed.hashtags.map(tag => tag.name)
  return {
    slug: 'feed-' + feed.id, remoteId: feed.id, remoteAlias: feed.alias ?? undefined,
    number: String(feed.id).padStart(3, '0'), title: feed.title || 'Untitled',
    kind: tags[0] || '文章', year: Number.isNaN(date.getTime()) ? '' : String(date.getFullYear()),
    body: feed.content !== undefined ? [feed.content] : [], content: feed.content,
    summary: feed.summary, tags, draft: feed.draft === 1 || type === 'draft',
    listed: feed.listed !== undefined ? feed.listed === 1 : type !== 'unlisted', createdAt: date
  }
}

export function articlePayload(post: BasementArticle) {
  const content = post.content ?? post.body.join('\n\n')
  return {
    title: post.title.trim(), alias: post.remoteAlias, content,
    summary: post.summary ?? content.replace(/\s+/g, ' ').slice(0, 100),
    tags: [...(post.tags ?? (post.kind ? [post.kind] : []))],
    listed: post.listed ?? true, draft: post.draft ?? true,
    createdAt: post.createdAt?.toISOString()
  }
}

// Uses the existing Rin endpoints. No new database or production credentials.
export async function blogRequest<T>(endpoint: string, path: string, token?: string,
  options: { method?: 'GET' | 'POST' | 'DELETE'; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const headers: Record<string, string> = {}
  if (token) headers.Authorization = `Bearer ${token}`
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  const response = await fetch(endpoint.replace(/\/$/, '') + path, {
    method: options.method ?? 'GET', headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal ?? AbortSignal.timeout(15000)
  })
  const text = await response.text()
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new Error('权限不足或登录已过期，请重新使用 GitHub 登录。')
    throw new Error(`文章 API 返回 ${response.status}，未完成操作。`)
  }
  try { return JSON.parse(text) as T } catch { return text as T }
}
