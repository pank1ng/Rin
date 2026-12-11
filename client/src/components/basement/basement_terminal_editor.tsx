import { lazy, Suspense, useContext, useEffect, useRef, useState } from 'react'
import type { BasementArticle } from './basement_blog_content'
import { markdownImport } from './basement_blog_import'

import { ProfileContext } from '../../state/profile'
import { readEditorDraft, useEditorDraft } from './basement_editor_draft'

const MarkdownEditor = lazy(() => import('../markdown_editor').then(module => ({ default: module.MarkdownEditor })))

export type PublicationOptions = { draft: boolean; listed: boolean; summary: string; tags: string[] }

export function BasementTerminalEditor({ slug, post, onSave, onClose, initialKind = '', categoryNames, autoImport = false, appearance = 'terminal' }: {
  slug: string; post?: BasementArticle
  onSave: (title: string, body: string, kind: string, options: PublicationOptions) => Promise<boolean>
  onClose: () => void
  initialKind?: string; categoryNames?: readonly string[]; autoImport?: boolean; appearance?: 'terminal' | 'blog'
}) {
  const profile = useContext(ProfileContext)
  const draftKey = `soyverse-editor:${profile?.id ?? 'guest'}:${post?.remoteId ?? 'new'}`
  const [initial] = useState(() => ({ title: post?.title ?? '', kind: post?.tags?.[0] ?? post?.kind ?? initialKind,
    body: post?.content ?? post?.body.join('\n\n') ?? '', draft: post?.draft ?? true,
    listed: post?.listed ?? true, summary: post?.summary ?? '', tags: post?.tags?.slice(1).join(' # ') ?? '' }))
  const [recovery] = useState(() => readEditorDraft(draftKey, initial))
  const [title, setTitle] = useState(recovery.value.title)
  const [kind, setKind] = useState(recovery.value.kind)
  const [body, setBody] = useState(recovery.value.body)
  const [draft, setDraft] = useState(recovery.value.draft)
  const [listed, setListed] = useState(recovery.value.listed)
  const [summary, setSummary] = useState(recovery.value.summary)
  const [tags, setTags] = useState(recovery.value.tags)
  const [message, setMessage] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const snapshot = JSON.stringify({ title, body, kind, draft, listed, summary, tags })
  const protection = useEditorDraft(draftKey, { title, body, kind, draft, listed, summary, tags }, initial)
  const saved = protection.saved
  const confirmExit = useRef(false)
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)
  const fileInput = useRef<HTMLInputElement>(null)
  useEffect(() => { input.current?.focus(); if (autoImport) fileInput.current?.click() }, [autoImport])

  const save = async () => {
    if (busy.current) return
    if (!title.trim() || !body.trim()) { setMessage('nano: 请填写标题和正文。'); return }
    setSaving(true)
    busy.current = true
    setMessage('正在连接文章数据库…')
    let result = false
    try { result = await onSave(title.trim(), body, kind.trim(), { draft, listed, summary, tags: [kind.trim(), ...tags.split('#').map(tag => tag.trim())].filter((tag, index, all) => Boolean(tag) && all.indexOf(tag) === index) }) } catch { result = false }
    setSaving(false)
    busy.current = false
    if (!result) { setMessage('nano: 写入失败。请确认管理员登录、网络和文章 API。'); return }
    saved.current = snapshot
    protection.clear()
    confirmExit.current = false
    setMessage(draft ? '[ 草稿已保存，访客不可见 ]' : '[ 已发布到 Soyverse 文章库 ]')
  }
  const close = () => {
    if (busy.current) return
    if (snapshot === saved.current || confirmExit.current) { protection.clear(); onClose(); return }
    confirmExit.current = true
    setMessage('还有未保存的内容。Ctrl+O 保存；再次 Ctrl+X 放弃修改。')
  }

  return <section className="soy-terminal__editor" data-appearance={appearance} aria-label="文章编辑器" aria-busy={saving} onKeyDown={event => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return
    const key = event.key.toLowerCase()
    if (key === 'o') { event.preventDefault(); save() }
    // Leave Ctrl+X available for cutting highlighted text in an editor field.
    if (key === 'x' && (!(event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)
      || event.target.selectionStart === event.target.selectionEnd) && !((event.target as HTMLElement).closest('.monaco-editor'))) { event.preventDefault(); close() }
  }}>
    <p className="soy-terminal__editor-bar">{appearance === 'blog' ? (post?.remoteId ? '编辑文章' : '新建文章') : `nano · ${slug}.md · ${post?.remoteId ? 'EDIT' : 'NEW DRAFT'}`}</p>
    <input ref={fileInput} type="file" accept=".md,.markdown,text/markdown,text/plain" hidden onChange={async event => {
      const file = event.target.files?.[0]
      event.target.value = ''
      if (!file) return
      try {
        if (file.size > 2 * 1024 * 1024) throw new Error('Markdown 文件请控制在 2 MB 内。')
        const imported = markdownImport(file.name, await file.text())
        if ((title || body) && !window.confirm('导入文件将替换编辑区的标题和正文，继续吗？')) return
        setTitle(imported.title); setBody(imported.content); confirmExit.current = false
        setMessage('文件已导入编辑区。请检查内容，再保存草稿或发布；没有自动上传。')
      } catch (cause) { setMessage(cause instanceof Error ? cause.message : '无法导入文件。') }
    }} />
    <fieldset disabled={saving}>
    <label>标题<input ref={input} value={title} maxLength={100} onChange={event => {
      confirmExit.current = false; setTitle(event.target.value)
    }} /></label>
    <label>分类（第一个标签）<input value={kind} list={categoryNames ? 'soy-blog-category-options' : undefined} maxLength={40} placeholder="例如：旅途、收藏、技术" onChange={event => {
      confirmExit.current = false; setKind(event.target.value)
    }} /></label>
    {categoryNames && <datalist id="soy-blog-category-options">{categoryNames.map(name => <option key={name} value={name} />)}</datalist>}
    <label>其他标签（用 # 分隔）<input value={tags} maxLength={400} onChange={event => { confirmExit.current = false; setTags(event.target.value) }} /></label>
    <label>摘要<input value={summary} maxLength={1000} onChange={event => { confirmExit.current = false; setSummary(event.target.value) }} /></label>
    {recovery.restored && <p role="status">已恢复本标签页的未保存草稿，尚未写入服务器。</p>}
    {protection.storageError && <p role="alert">浏览器草稿存储不可用，请及时保存到服务器或复制备份。</p>}
    <div className="soy-terminal__markdown-body" aria-label="正文（Markdown）">
      <Suspense fallback={<p role="status">加载 Markdown 编辑器…</p>}><MarkdownEditor content={body} disabled={saving} setContent={value => { confirmExit.current = false; setBody(value.slice(0, 512000)) }} /></Suspense>
    </div>
    <div className="soy-terminal__publication">
      <label><input type="checkbox" checked={draft} onChange={event => { confirmExit.current = false; setDraft(event.target.checked) }} />仅存草稿（访客不可见）</label>
      <label><input type="checkbox" checked={listed} onChange={event => { confirmExit.current = false; setListed(event.target.checked) }} />发布后列在博客目录</label>
    </div>
    </fieldset>
    {message && <output>{message}</output>}
    <div className="soy-terminal__editor-actions">
      <button type="button" onClick={() => void save()} disabled={saving}>{saving ? '写入中…' : '^O 保存'}</button>
      <button type="button" onClick={() => fileInput.current?.click()} disabled={saving}>导入 .md</button>
      <button type="button" onClick={close}>^X 退出</button>
    </div>
  </section>
}
