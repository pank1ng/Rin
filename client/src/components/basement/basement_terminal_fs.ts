import { BASEMENT_ARTICLES, type BasementArticle } from './basement_blog_content'

export const LOCAL_POSTS_KEY = 'soyverse-machine-posts-v1'
export const TERMINAL_THEME_KEY = 'soyverse-machine-theme-v1'
const ANSI_COLORS = ['0', '1', '2', '3', '4', '5', '6', '7'] as const
export type TerminalTheme = 'amber' | typeof ANSI_COLORS[number]
export const isAnsiColor = (value: string): value is typeof ANSI_COLORS[number] => ANSI_COLORS.some(color => value === color)
export const validPostSlug = (slug: string) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug.length <= 64

export function readLocalPosts(): BasementArticle[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(LOCAL_POSTS_KEY) ?? '[]')
    if (!Array.isArray(data)) return []
    const seen = new Set(BASEMENT_ARTICLES.map(post => post.slug))
    return data.slice(0, 100).filter((post): post is BasementArticle => {
      if (!post || typeof post.slug !== 'string' || !validPostSlug(post.slug) || seen.has(post.slug)
        || typeof post.title !== 'string' || !post.title.trim() || post.title.length > 100
        || typeof post.kind !== 'string' || typeof post.year !== 'string' || typeof post.number !== 'string'
        || !Array.isArray(post.body) || !post.body.every((value: unknown) => typeof value === 'string')
        || post.body.join('\n\n').length > 16000) return false
      seen.add(post.slug)
      return true
    })
  } catch { return [] }
}

export function readTerminalTheme(): TerminalTheme {
  try {
    const saved = localStorage.getItem(TERMINAL_THEME_KEY)
    return saved && isAnsiColor(saved) ? saved : 'amber'
  } catch { return 'amber' }
}

type TerminalToken = { text: string; operator?: true }

// Lex just the syntax understood by the virtual filesystem. No system shell,
// variable expansion, network access, or pipelines are involved.
export function terminalTokens(line: string): TerminalToken[] | null {
  const words: TerminalToken[] = []
  let word = '', quote = '', escape = false, pending = false
  const flush = () => { if (pending) words.push({ text: word }); word = ''; pending = false }
  for (let i = 0; i < line.length; i++) {
    const char = line[i]
    if (escape) { word += char; escape = false; continue }
    if (char === '\\' && quote !== "'") { escape = pending = true; continue }
    if (quote) {
      if (char === quote) quote = ''
      else word += char
    } else if (char === "'" || char === '"') {
      quote = char; pending = true
    } else if (/\s/.test(char)) {
      flush()
    } else if (char === '>') {
      flush()
      const append = line[i + 1] === '>'
      words.push({ text: append ? '>>' : '>', operator: true })
      if (append) i++
    } else {
      if ('|;&<`'.includes(char)) return null
      word += char; pending = true
    }
  }
  if (escape || quote) return null
  flush()
  return words
}

export const TERMINAL_ROOT = '/soy/machine'
export function resolveTerminalPath(input: string, cwd: string) {
  const path = input === '~' ? TERMINAL_ROOT : input.startsWith('~/') ? TERMINAL_ROOT + input.slice(1) : input
  const stack = path.startsWith('/') ? [] : cwd.split('/').filter(Boolean)
  for (const segment of path.split('/')) {
    if (segment === '..') stack.pop()
    else if (segment && segment !== '.') stack.push(segment)
  }
  return '/' + stack.join('/')
}

export function postSlugForPath(path: string) {
  const slug = /^\/soy\/machine\/blog\/([^/]+?)(?:\.md)?$/.exec(path)?.[1]
  return slug && validPostSlug(slug) ? slug : null
}
