export function removePublicArticleDetailCache(raw) {
  const value = JSON.parse(raw)
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Public cache must be a JSON object')
  const keys = Object.keys(value).filter(key => key.startsWith('feed_'))
  for (const key of keys) delete value[key]
  return { value, removed: keys.length }
}
