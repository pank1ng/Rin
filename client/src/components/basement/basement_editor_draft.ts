import { useEffect, useRef, useState } from 'react'

export type EditorDraft = { title: string; body: string; kind: string; draft: boolean; listed: boolean; summary: string; tags: string }
const active = new Map<symbol, () => boolean>()
export function confirmEditorNavigation() {
  return ![...active.values()].some(isDirty => isDirty()) || window.confirm('有未保存的文章。离开后可在本标签页重新打开编辑器恢复；仍要离开吗？')
}
export function readEditorDraft(key: string, fallback: EditorDraft): { value: EditorDraft; restored: boolean } {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || 'null')
    if (value && ['title', 'body', 'kind', 'summary', 'tags'].every(name => typeof value[name] === 'string') && typeof value.draft === 'boolean' && typeof value.listed === 'boolean')
      return { value, restored: true }
  } catch { /* Storage may be unavailable or malformed. */ }
  return { value: fallback, restored: false }
}
export function useEditorDraft(key: string, value: EditorDraft, initial: EditorDraft) {
  const snapshot = JSON.stringify(value)
  const saved = useRef(JSON.stringify(initial))
  const dirty = snapshot !== saved.current
  const dirtyRef = useRef(dirty); dirtyRef.current = dirty
  const [storageError, setStorageError] = useState(false)
  useEffect(() => {
    try {
      if (dirty) sessionStorage.setItem(key, snapshot)
      else sessionStorage.removeItem(key)
      setStorageError(false)
    } catch { setStorageError(true) }
  }, [key, snapshot, dirty])
  useEffect(() => {
    const id = Symbol(key)
    active.set(id, () => dirtyRef.current)
    const warn = (event: BeforeUnloadEvent) => { if (dirtyRef.current) { event.preventDefault(); event.returnValue = '' } }
    window.addEventListener('beforeunload', warn)
    return () => { active.delete(id); window.removeEventListener('beforeunload', warn) }
  }, [key])
  const clear = () => { try { sessionStorage.removeItem(key) } catch { /* Optional cache. */ } }
  return { dirty, storageError, saved, clear }
}
