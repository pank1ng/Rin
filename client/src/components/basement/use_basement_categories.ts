import { useCallback, useEffect, useRef, useState } from 'react'
import { getCookie } from 'typescript-cookie'
import { endpoint } from '../../main'
import type { Profile } from '../../state/profile'
import { blogRequest } from './basement_blog_api'

export type BlogCategory = { id: number; name: string; feeds: number }
export function useBasementCategories(profile?: Profile) {
  const [categories, setCategories] = useState<BlogCategory[]>([])
  const [error, setError] = useState('')
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const generation = useRef(0)
  const identity = `${profile?.id ?? 'guest'}:${profile?.permission ?? false}`
  const currentIdentity = useRef(identity)
  currentIdentity.current = identity
  const invalidate = useCallback(() => { generation.current++ }, [])
  const refresh = useCallback(async () => {
    const version = ++generation.current
    setStatus('loading'); setError('')
    try {
      const result = await blogRequest<BlogCategory[]>(endpoint, '/tag/', getCookie('token'))
      if (version !== generation.current || currentIdentity.current !== identity) return
      if (!Array.isArray(result) || !result.every(entry => Number.isInteger(entry.id) && typeof entry.name === 'string')) throw new Error('分类响应格式不正确。')
      setCategories(result); setStatus('ready')
    } catch (cause) {
      if (version !== generation.current || currentIdentity.current !== identity) return
      setStatus('error'); setError(cause instanceof Error ? cause.message : '分类读取失败。')
    }
  }, [identity])
  useEffect(() => { void refresh(); return invalidate }, [refresh, invalidate])

  const add = async (name: string) => {
    const token = getCookie('token')
    if (!profile?.permission || !token) return null
    const normalized = name.trim()
    if (!normalized || normalized.length > 40 || [...normalized].some(char => char.charCodeAt(0) < 32 || char === '#')) { setError('分类名应为 1～40 个字符，不能含 # 或控制字符。'); return null }
    if (categories.some(category => category.name === normalized)) { setError('该分类已存在。'); return null }
    try {
      const result = await blogRequest<BlogCategory>(endpoint, '/tag/', token, { method: 'POST', body: { name: normalized } })
      if (currentIdentity.current !== identity) return null
      if (!result || !Number.isInteger(result.id)) throw new Error('未收到分类保存结果，请刷新后核对。')
      generation.current++
      setCategories(current => [...current.filter(entry => entry.id !== result.id), result]); setError(''); setStatus('ready')
      return result
    } catch (cause) { setError(cause instanceof Error ? cause.message : '分类保存失败。'); return null }
  }
  const remove = async (category: BlogCategory) => {
    const token = getCookie('token')
    if (!profile?.permission || !token) return false
    try {
      await blogRequest(endpoint, '/tag/' + category.id, token, { method: 'DELETE' })
      if (currentIdentity.current !== identity) return false
      generation.current++
      setCategories(current => current.filter(entry => entry.id !== category.id)); setError(''); setStatus('ready')
      return true
    } catch (cause) { setError(cause instanceof Error ? cause.message : '分类删除失败。'); return false }
  }
  return { categories, error, status, refresh, add, remove }
}

export type BlogCategoriesController = ReturnType<typeof useBasementCategories>
