import { useEffect, useRef, useState } from 'react'
import type { Profile } from '../../state/profile'
import type { BasementArticle } from './basement_blog_content'
import { languageIndex, ROOM_NAMES, ROOM_SUMMARIES, type BasementLanguage } from './basement_locale'
import type { BasementRoomId } from './basement_original_scenes'
import { BasementMachineWordmark } from './basement_machine_wordmark'
import { machineScreenRoll, MACHINE_BOOT_END } from './basement_machine_boot'
import { BasementMachineBootView } from './basement_machine_boot_view'
import { crtCssTransform, type ScreenQuad } from './basement_crt_projection'
import { readTerminalTheme, TERMINAL_ROOT, TERMINAL_THEME_KEY } from './basement_terminal_fs'
import { terminalCommand } from './basement_terminal_commands'
import { BasementTerminalEditor, type PublicationOptions } from './basement_terminal_editor'
import { BasementMarkdown } from './basement_markdown'
import { BasementBlogStatus, type BlogStatusProps } from './basement_blog_status'
import './basement_machine.css'

type Room = { id: BasementRoomId; index: string; nav: string }
const alias = (id: BasementRoomId) => id === 'room' ? 'home' : id

export function BasementMachine({ rooms, active, language, intro, articles, initialArticle, bootCompleted, arcadePreview, profile, onRoom, onHuman, onLanguage, onSavePost, onDeletePost, onLoadArticle, onLogout, onLogin, blogStatus, blogError, onRefresh }: {
  rooms: readonly Room[]; active: BasementRoomId; language: BasementLanguage;
  intro: readonly [string, string]; articles: readonly BasementArticle[]; initialArticle: string | null;
  profile?: Profile; onDeletePost: (post: BasementArticle) => Promise<boolean>; onLoadArticle: (id: number) => void; onLogout: () => void
  onLogin: () => void
  bootCompleted: boolean;
  arcadePreview: { elapsed: number; quad: ScreenQuad | null } | null;
  onRoom: (room: BasementRoomId) => void; onHuman: (room?: BasementRoomId) => void; onLanguage: () => void
  onSavePost: (post: BasementArticle) => Promise<BasementArticle | null>
} & BlogStatusProps) {
  const [elapsed, setElapsed] = useState(bootCompleted ? MACHINE_BOOT_END : 0)
  const [input, setInput] = useState('')
  const [log, setLog] = useState('')
  const [theme, setTheme] = useState(readTerminalTheme)
  const [editing, setEditing] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<BasementArticle | null>(null)
  const [deleting, setDeleting] = useState(false)
  const saving = useRef(false)
  const deletingRef = useRef(false)
  const [slug, setSlug] = useState(initialArticle)
  const article = articles.find(article => article.slug === slug)
  const heading = useRef<HTMLHeadingElement>(null)
  const shell = useRef<HTMLElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const commandInput = useRef<HTMLInputElement>(null)
  const commandHistory = useRef<string[]>([])
  const historyIndex = useRef(0)
  const draftCommand = useRef('')
  const ready = elapsed >= MACHINE_BOOT_END
  const previewing = arcadePreview !== null
  const roll = machineScreenRoll(arcadePreview?.elapsed ?? elapsed)
  const visibleRoll = previewing && !arcadePreview.quad ? 0 : roll
  const cwd = active === 'room' ? TERMINAL_ROOT : TERMINAL_ROOT + '/' + alias(active)
  const lang = languageIndex(language)
  const roomForPath = (path: string) => rooms.find(room => TERMINAL_ROOT + '/' + alias(room.id) === path)?.id ?? 'room'
  const copy = {
    'zh-CN': { skip: '跳过加载', archive: '文章归档', human: '回到 3D 地下室', prompt: '终端指令', launch: '运行', games: '回 3D 游玩', intro: '空间介绍', notes: '空间笔记', comment: '地下室的纯文本索引：房间、收藏与写作。', unknown: '指令未找到。输入 help 查看可用命令。' },
    en: { skip: 'Skip startup', archive: 'Article archive', human: 'Back to the 3D basement', prompt: 'Terminal command', launch: 'Run', games: 'Play in 3D', intro: 'About the space', notes: 'Field notes', comment: 'A plain-text index of the basement: rooms, collections and writing.', unknown: 'Command not found. Type help for available commands.' },
    ja: { skip: '起動をスキップ', archive: '記事一覧', human: '3D 地下室に戻る', prompt: 'コマンド', launch: '実行', games: '3D で遊ぶ', intro: '空間について', notes: 'フィールドノート', comment: '地下室のテキスト索引：部屋、コレクション、記事。', unknown: '不明なコマンドです。help で一覧を表示。' }
  }[language]

  useEffect(() => {
    if (ready) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setElapsed(MACHINE_BOOT_END); return }
    const start = performance.now()
    const timer = window.setInterval(() => setElapsed(Math.min(MACHINE_BOOT_END, performance.now() - start)), 45)
    return () => window.clearInterval(timer)
  }, [ready])
  useEffect(() => {
    if (shell.current) shell.current.inert = previewing
    if (content.current) content.current.inert = !ready
    if (ready && !previewing) heading.current?.focus({ preventScroll: true })
  }, [previewing, ready])
  useEffect(() => {
    if (article?.remoteId && article.content === undefined) onLoadArticle(article.remoteId)
  }, [article?.remoteId, article?.content, onLoadArticle])
  useEffect(() => { setPendingDelete(null) }, [active])
  useEffect(() => {
    if (!profile?.permission) { setEditing(null); setPendingDelete(null) }
  }, [profile?.permission])

  const run = (value: string) => {
    const text = value.trim()
    if (!text) return
    const history = commandHistory.current
    if (history.at(-1) !== text) history.push(text)
    if (history.length > 60) history.shift()
    historyIndex.current = history.length
    draftCommand.current = ''
    setInput('')
    const result = terminalCommand(text, cwd, rooms.map(room => alias(room.id)), articles,
      path => ROOM_SUMMARIES[roomForPath(path)].map(line => line[lang]).join('\n\n'))
    if (result.type === 'exit') { onHuman(); return }
    if (result.type === 'print') setLog(result.text)
    else if (result.type === 'directory') {
      onRoom(roomForPath(result.directory))
      setSlug(null); setLog('')
    } else if (result.type === 'open') {
      onRoom('blog'); setSlug(result.post.slug); setLog('')
      requestAnimationFrame(() => content.current?.querySelector('.soy-terminal__articles')?.scrollIntoView({ block: 'nearest' }))
    } else if (result.type === 'edit') {
      const existing = articles.find(post => post.slug === result.slug)
      if (!profile?.permission) setLog('nano: Permission denied. 请先从街机使用 GitHub 管理员登录。')
      else if (existing && !existing.remoteId) setLog('nano: 本地示例/旧草稿只读，请导入到新文章后保存。')
      else if (existing?.remoteId && existing.content === undefined) { onLoadArticle(existing.remoteId); setSlug(existing.slug); onRoom('blog'); setLog('正在载入正文，载入后可编辑。') }
      else { setEditing(result.slug); setLog('') }
    } else if (result.type === 'write') {
      if (!profile?.permission) { setLog('sh: Permission denied. 需要 GitHub 管理员权限。'); return }
      const existing = articles.find(post => post.slug === result.slug)
      if (existing && !existing.remoteId) { setLog('sh: 本地示例/旧草稿只读'); return }
      if (existing?.remoteId && existing.content === undefined) { onLoadArticle(existing.remoteId); setLog('sh: 正在读取原文，请载入完成后重试；未执行写入。'); return }
      const currentBody = existing?.content ?? existing?.body.join('\n\n') ?? ''
      const payload = result.text.trimEnd()
      const heading = !result.append && /^#\s+([^\n]+)(?:\n|$)/.exec(payload)
      const body = result.append ? [currentBody, payload].filter(Boolean).join('\n')
        : heading ? payload.slice(heading[0].length).trimStart() : payload
      const title = heading ? heading[1].trim() : existing?.title ?? result.slug
      void savePost(result.slug, title, body).then(saved => { if (!saved) setLog('sh: 写入失败。需要 GitHub 管理员权限。') })
    } else if (result.type === 'color') {
      setTheme(result.theme); setLog('')
      try { localStorage.setItem(TERMINAL_THEME_KEY, result.theme) } catch { /* current session */ }
    } else setLog('')
  }

  const savePost = async (postSlug: string, title: string, body: string, kind?: string, options?: PublicationOptions) => {
    if (!profile?.permission) { setLog('permission denied: 需要 GitHub 管理员登录后写入文章。'); return false }
    if (saving.current || !title || title.length > 100 || body.length > 512000) return false
    const existing = articles.find(post => post.slug === postSlug)
    const number = existing?.number ?? String(Math.max(0, ...articles.map(post => Number(post.number) || 0)) + 1).padStart(3, '0')
    const category = kind === undefined ? existing?.kind : kind
    saving.current = true
    try {
      const saved = await onSavePost({
        ...existing, ...options, slug: postSlug,
        remoteAlias: existing?.remoteAlias ?? (existing?.remoteId ? undefined : postSlug),
        title, number, kind: category || 'Soyverse',
        draft: options?.draft ?? existing?.draft ?? true,
        listed: options?.listed ?? existing?.listed ?? true,
        year: existing?.year ?? String(new Date().getFullYear()), body: [body], content: body
      })
      if (!saved) return false
      onRoom('blog'); setSlug(saved.slug)
      if (editing === postSlug) setEditing(saved.slug)
      setLog(saved.draft ? '[ 草稿已保存，访客不可见 ]' : '[ 文章已发布 ]')
      return true
    } finally { saving.current = false }
  }

  const createPost = () => {
    if (!profile?.permission) { setLog('permission denied: 需要 GitHub 管理员登录。'); return }
    setEditing('post-' + Date.now().toString(36)); setLog('')
  }
  const confirmDelete = async () => {
    if (!pendingDelete || !profile?.permission || deletingRef.current) return
    deletingRef.current = true; setDeleting(true)
    try {
      const deleted = await onDeletePost(pendingDelete)
      setLog(deleted ? `rm: deleted ${pendingDelete.remoteId}` : 'rm: 删除失败。请确认管理员登录和 API 连接。')
      if (deleted && slug === pendingDelete.slug) setSlug(null)
      if (deleted) setPendingDelete(null)
    } finally { deletingRef.current = false; setDeleting(false) }
  }

  return (
    <section ref={shell} className={previewing ? 'soy-terminal soy-terminal--preview' : 'soy-terminal'}
      data-phase={previewing ? 'preview' : ready ? 'ready' : 'boot'}
      data-theme={theme}
      style={previewing ? {
        transform: crtCssTransform(arcadePreview.quad, document.documentElement.clientWidth, window.innerHeight, visibleRoll),
        clipPath: `inset(${(1 - visibleRoll) * 100}% 0 0 0)`
      } : undefined}
      aria-label="Soyverse Machine" aria-hidden={previewing || undefined}>
      <div className="soy-terminal__shell">
        <div ref={content} className="soy-terminal__content" aria-hidden={!ready || undefined}
          style={previewing ? { transform: `translateY(${(1 - visibleRoll) * 100}svh)` }
            : ready ? undefined : { transform: `translateY(${(1 - roll) * 100}svh)`, clipPath: `inset(0 0 ${(1 - roll) * 100}svh)` }}>
          <h1 tabIndex={-1} ref={heading} aria-label="Soy-Verse · Machine-readable index"><BasementMachineWordmark /></h1>
          <nav className="soy-terminal__nav" aria-label="Room directories">
            {rooms.map(room => <button type="button" key={room.id} aria-pressed={active === room.id}
              aria-label={ROOM_NAMES[room.id][lang]} title={`/${alias(room.id)}`} onClick={() => { onRoom(room.id); setSlug(null); setLog('') }}>
              {room.nav}
            </button>)}
            <button type="button" className="soy-terminal__return" aria-label={copy.human} onClick={() => onHuman()}>HUMAN ↗</button>
          </nav>
          <p className="soy-terminal__caption">SOY-VERSE :: MACHINE-READABLE INDEX</p>
          <p className="soy-terminal__comment"># {copy.comment}</p>
          <div className="soy-terminal__account" aria-live="polite">
            {profile
              ? <><span>[{profile.permission ? 'ADMIN' : 'USER'}] {profile.name}</span>{profile.permission && active === 'blog' && <button type="button" onClick={createPost}>+ NEW POST</button>}<button type="button" onClick={onLogout}>LOGOUT</button></>
              : <span>READ ONLY · <button type="button" onClick={onLogin}>GITHUB LOGIN</button></span>}
          </div>
          <BasementBlogStatus blogStatus={blogStatus} blogError={blogError} onRefresh={onRefresh} />
          <div className="soy-terminal__workspace">
            <article aria-label={ROOM_NAMES[active][lang]}>
              <p className="soy-terminal__rule">— {active === 'room' ? 'ABOUT' : ROOM_NAMES[active][1]} <span className="sr-only">/rooms/{alias(active)}/README</span></p>
              <dl className="soy-terminal__facts">
                <dt>NAME <span aria-hidden="true">..........................</span></dt><dd>{active === 'room' ? 'SOY-VERSE' : ROOM_NAMES[active][lang]}</dd>
                <dt>PATH <span aria-hidden="true">..........................</span></dt><dd>{cwd}</dd>
                <dt>README <span aria-hidden="true">..........................</span></dt><dd>{ROOM_SUMMARIES[active].map(row => <p key={row[1]}>{row[lang]}</p>)}</dd>
              </dl>
              <div className="soy-terminal__links">
                {(active === 'basketball' || active === 'lab') && <button type="button" onClick={() => onHuman(active)}>{copy.games} ↗</button>}
              </div>
              {active === 'blog' && <div className="soy-terminal__articles">
                <h2 className="soy-terminal__rule">— POSTS / {copy.archive}</h2>
                {article ? <>
                  <button type="button" onClick={() => setSlug(null)}>← {copy.archive}</button>
                  {profile?.permission && article.remoteId && article.content !== undefined && <div className="soy-terminal__article-actions"><button type="button" onClick={() => setEditing(article.slug)}>nano EDIT</button><button type="button" onClick={() => setPendingDelete(article)}>rm DELETE</button></div>}
                  {article.remoteId && article.content === undefined && <p>Loading post content…</p>}
                  <h3 lang="zh-CN">{article.title}</h3><small lang="zh-CN">{article.kind} / {article.year}</small>
                  {article.content !== undefined ? <div className="soy-terminal__markdown"><BasementMarkdown content={article.content} /></div> : article.body.map((paragraph, i) => <p lang="zh-CN" className="soy-terminal__paragraph" key={i}>{paragraph}</p>)}
                  {article.remoteId && article.content === undefined && blogError && <button type="button" onClick={() => onLoadArticle(article.remoteId!)}>重试读取正文</button>}
                </> : <>
                  {articles.filter(entry => !entry.draft).map(entry => <button type="button" key={entry.slug} onClick={() => { setSlug(entry.slug); if (entry.remoteId) onLoadArticle(entry.remoteId) }}>
                    <small>{entry.number}</small> <span lang="zh-CN">{entry.title}</span> <small>{entry.draft ? '[DRAFT]' : '↗'}</small>
                  </button>)}
                  {profile?.permission && articles.some(entry => entry.draft) && <details className="soy-terminal__drafts"><summary>DRAFTS / {articles.filter(entry => entry.draft).length}</summary>{articles.filter(entry => entry.draft).map(entry => <button type="button" key={entry.slug} onClick={() => { setSlug(entry.slug); if (entry.remoteId) onLoadArticle(entry.remoteId) }}>{entry.number} · {entry.title}</button>)}</details>}
                </>}
                {pendingDelete && <div className="soy-terminal__confirm" role="alert"><span>rm: 永久删除 “{pendingDelete.title}”？此操作不可撤销。</span><button type="button" disabled={deleting} onClick={() => void confirmDelete()}>[y] CONFIRM</button><button type="button" disabled={deleting} onClick={() => setPendingDelete(null)}>[n] CANCEL</button></div>}
              </div>}
            </article>
          </div>
          <form className="soy-terminal__prompt" onSubmit={event => { event.preventDefault(); run(input) }}>
            <label htmlFor="soy-machine-command"><span aria-hidden="true" className="soy-terminal__ps1">soy@machine:{cwd.replace(TERMINAL_ROOT, '~')} </span>$ <span className="sr-only">{copy.prompt}</span></label>
            <input id="soy-machine-command" ref={commandInput} maxLength={256} autoComplete="off" autoCapitalize="off" spellCheck={false} value={input}
              onChange={e => setInput(e.target.value)} placeholder="help · cd ~/blog · tput setaf 2"
              onKeyDown={event => {
                if (event.nativeEvent.isComposing) return
                const history = commandHistory.current
                if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
                  if (!history.length) return
                  event.preventDefault()
                  if (historyIndex.current === history.length) draftCommand.current = input
                  historyIndex.current = Math.max(0, Math.min(history.length, historyIndex.current + (event.key === 'ArrowUp' ? -1 : 1)))
                  setInput(history[historyIndex.current] ?? draftCommand.current)
                }
              }} />
            <button type="submit">{copy.launch} ↵</button>
          </form>
          {log && <output className="soy-terminal__output" aria-live="polite">{log}</output>}
          {editing && profile?.permission && <BasementTerminalEditor key={editing} slug={editing} post={articles.find(post => post.slug === editing)}
            onSave={(title, body, kind, options) => savePost(editing, title, body, kind, options)} onClose={() => { setEditing(null); commandInput.current?.focus() }} />}
          <div className="soy-terminal__files">
            <details><summary>README.md <span>{copy.intro}</span></summary><h2>{intro[0]}</h2><p>{intro[1]}</p></details>
            <details><summary>FIELD_NOTES.md <span>{copy.notes}</span></summary>
              {articles.map(note => <p key={note.slug}><button type="button" lang="zh-CN" onClick={() => { onRoom('blog'); setSlug(note.slug) }}>
                {note.number} / {note.title} · {note.kind} · {note.year}
              </button></p>)}
            </details>
            <div><button type="button" onClick={onLanguage}>{['中文', 'English', '日本語'][lang]} ↻</button></div>
          </div>
        </div>
        {!ready && <div className="soy-terminal__boot-cover" style={{ transform: `translateY(-${roll * 100}svh)` }}>
          <BasementMachineBootView elapsed={elapsed} onSkip={() => setElapsed(MACHINE_BOOT_END)} skipLabel={copy.skip} />
        </div>}
      </div>
    </section>
  )
}
