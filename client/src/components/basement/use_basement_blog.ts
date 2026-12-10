import { useCallback, useEffect, useRef, useState } from 'react'
import { getCookie } from 'typescript-cookie'
import { endpoint } from '../../main'
import type { Profile } from '../../state/profile'
import type { BasementArticle } from './basement_blog_content'
import { articlePayload, blogRequest, feedToArticle, type BlogFeed } from './basement_blog_api'

export function useBasementBlog(profile?: Profile) {
  const [posts, setPosts] = useState<BasementArticle[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState('')
  const generation = useRef(0)
  const loading = useRef(new Set<number | string>())
  const identity = `${profile?.id ?? 'guest'}:${profile?.permission ?? false}`
  const identityRef = useRef(identity)
  identityRef.current = identity
  const invalidate = useCallback(() => { generation.current++ }, [])

  const refresh = useCallback(async () => {
    const version = ++generation.current
    loading.current.clear()
    setStatus('loading'); setError('')
    const next = new Map<number, BasementArticle>()
    try {
      for (const type of profile?.permission ? ['normal', 'draft', 'unlisted'] : ['normal']) {
        // API paginates at 50. Do not silently truncate the archive.
        for (let page = 1; ; page++) {
          const data = await blogRequest<{ data: BlogFeed[]; hasNext: boolean }>(endpoint,
            `/feed/?page=${page}&limit=50&type=${type}`, getCookie('token'))
          if (version !== generation.current || identityRef.current !== identity) return
          if (!data || !Array.isArray(data.data)) throw new Error('文章 API 响应格式不正确。')
          for (const feed of data.data) next.set(feed.id, feedToArticle(feed, type))
          if (!data.hasNext) break
          if (!data.data.length) throw new Error('文章 API 分页异常，请重试。')
        }
      }
      if (version !== generation.current || identityRef.current !== identity) return
      setPosts(current => [...next.values(), ...current.filter(post => post.remoteId && !next.has(post.remoteId) && !post.draft && post.listed === false)]); setStatus('ready')
    } catch (cause) {
      if (version !== generation.current || identityRef.current !== identity) return
      setError(cause instanceof Error ? cause.message : '文章服务暂不可用。')
      setStatus('error')
    }
  }, [identity, profile?.permission])

  useEffect(() => {
    setPosts([]); loading.current.clear()
    void refresh()
    return invalidate
  }, [refresh, invalidate])

  const load = useCallback(async (id: number | string) => {
    if (loading.current.has(id)) return
    const version = generation.current
    loading.current.add(id)
    try {
      const data = await blogRequest<BlogFeed>(endpoint, `/feed/${encodeURIComponent(id)}`, getCookie('token'))
      if (version !== generation.current || identityRef.current !== identity) return
      if (!data || typeof data.content !== 'string') throw new Error('文章正文暂不可用。')
      setPosts(current => [...current.filter(post => post.remoteId !== data.id), feedToArticle(data)])
      setError('')
    } catch (cause) {
      if (version === generation.current && identityRef.current === identity)
        setError(cause instanceof Error ? cause.message : '文章载入失败，请重试。')
    } finally { if (version === generation.current) loading.current.delete(id) }
  }, [identity])

  const save = async (post: BasementArticle): Promise<BasementArticle | null> => {
    const token = getCookie('token')
    if (!profile?.permission || !token) { setError('需要 GitHub 管理员权限。'); return null }
    const payload = articlePayload(post)
    if (!payload.title || !payload.content.trim()) return null
    try {
      const result = await blogRequest<{ insertedId: number } | string>(endpoint,
        post.remoteId ? `/feed/${post.remoteId}` : '/feed/', token, { method: 'POST', body: payload })
      if (identityRef.current !== identity) return null
      const id = post.remoteId ?? (typeof result === 'object' ? result.insertedId : undefined)
      if (!id) throw new Error('未收到保存结果，请刷新文章列表核对，勿重复提交。')
      const saved = { ...post, remoteId: id, slug: 'feed-' + id, number: String(id).padStart(3, '0') }
      setPosts(current => [...current.filter(entry => entry.remoteId !== id), saved])
      setError('')
      return saved
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '保存失败，请检查文章 API。')
      return null
    }
  }

  const remove = async (post: BasementArticle) => {
    const token = getCookie('token')
    if (!profile?.permission || !token || !post.remoteId) return false
    try {
      await blogRequest(endpoint, `/feed/${post.remoteId}`, token, { method: 'DELETE' })
      if (identityRef.current !== identity) return false
      setPosts(current => current.filter(entry => entry.remoteId !== post.remoteId))
      setError(''); return true
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '删除失败。'); return false
    }
  }

  const detachCategory = (name: string) => {
    generation.current++; loading.current.clear()
    setPosts(current => current.map(post => {
      const tags = (post.tags ?? []).filter(tag => tag !== name)
      return { ...post, tags, kind: tags[0] || '未分类' }
    }))
    setStatus('ready')
  }
  return { posts, status, error, refresh, load, save, remove, detachCategory }
}
