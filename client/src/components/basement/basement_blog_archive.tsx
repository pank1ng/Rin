import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import BasementBranchedMenu from '../reactbits/BasementBranchedMenu'
import type { BasementArticle } from './basement_blog_content'
import type { BasementLanguage } from './basement_locale'
import type { BlogCategoriesController, BlogCategory } from './use_basement_categories'
import { BasementMarkdown } from './basement_markdown'
import { BasementTerminalEditor, type PublicationOptions } from './basement_terminal_editor'
import { articleCategories, categoryGroups } from './basement_category_groups'
import './basement_blog_admin.css'

export type BlogManagementProps = {
  isAdmin?: boolean
  categories: BlogCategoriesController
  onSavePost: (post: BasementArticle) => Promise<BasementArticle | null>
  onDeletePost: (post: BasementArticle) => Promise<boolean>
}

const copy = {
  'zh-CN': { all: '所有文章', categories: '文章分类', back: '返回上一级', empty: '这个分类还没有文章。', add: '新建文章', import: '导入本地 Markdown', edit: '编辑', remove: '删除文章', addCategory: '添加分类', deleteCategory: '删除分类', name: '分类名称', cancel: '取消', confirm: '确认删除' },
  en: { all: 'All posts', categories: 'Categories', back: 'Back to parent', empty: 'No posts in this category.', add: 'New post', import: 'Import Markdown', edit: 'Edit', remove: 'Delete post', addCategory: 'Add category', deleteCategory: 'Delete category', name: 'Category name', cancel: 'Cancel', confirm: 'Confirm delete' },
  ja: { all: 'すべての記事', categories: 'カテゴリー', back: '上の階層へ戻る', empty: 'このカテゴリーには記事がありません。', add: '新規記事', import: 'Markdown を取り込む', edit: '編集', remove: '記事を削除', addCategory: 'カテゴリー追加', deleteCategory: 'カテゴリー削除', name: 'カテゴリー名', cancel: 'キャンセル', confirm: '削除を確認' }
}

export function BasementBlogArchive({ articles, language, isAdmin = false, categories, onLoadArticle, onSavePost, onDeletePost, loading = false }: {
  articles: readonly BasementArticle[]; loading?: boolean; language: BasementLanguage; onLoadArticle: (id: number | string) => void
} & BlogManagementProps) {
  const text = copy[language]
  const [category, setCategory] = useState<string | null>(() => new URLSearchParams(window.location.search).get('category'))
  const [slug, setSlug] = useState<string | null>(() => {
    const id = new URLSearchParams(window.location.search).get('post')
    return id ? (/^\d+$/.test(id) ? 'feed-' + id : id) : null
  })
  const [editing, setEditing] = useState<{ slug: string; imported: boolean } | null>(null)
  const [newCategory, setNewCategory] = useState('')
  const [addingCategory, setAddingCategory] = useState(false)
  const [pending, setPending] = useState<{ post: BasementArticle } | { category: BlogCategory } | null>(null)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const [message, setMessage] = useState('')
  const title = useRef<HTMLHeadingElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const editor = useRef<HTMLDivElement>(null)
  const publicArticles = useMemo(() => articles.filter(post => isAdmin || (!post.draft && post.listed !== false)), [articles, isAdmin])
  const groups = useMemo(() => categoryGroups(publicArticles, categories.categories), [publicArticles, categories.categories])
  const activeCategory = category && groups.has(category) ? category : null
  const article = articles.find(post => (isAdmin || !post.draft) && (post.slug === slug || post.remoteAlias === slug))
  const visible = activeCategory ? groups.get(activeCategory) ?? [] : publicArticles
  const reading = Boolean(article && !editing)
  const categoryRecord = categories.categories.find(entry => entry.name === activeCategory)
  const editingPost = articles.find(post => post.slug === editing?.slug)
  const menuItems = useMemo(() => [{ label: text.categories, children: [
    { value: '*', label: text.all }, ...[...groups.keys()].map(name => ({ value: name, label: name }))
  ] }], [groups, text])

  const attempted = useRef<string | null>(null)
  useEffect(() => {
    if (loading) { attempted.current = null; return }
    if (article?.remoteId && article.content === undefined) onLoadArticle(article.remoteId)
    else if (slug && !article && attempted.current !== slug) {
      attempted.current = slug
      void onLoadArticle(slug.replace(/^feed-/, ''))
    }
  }, [slug, article, onLoadArticle, loading])
  useEffect(() => {
    const restore = () => {
      const query = new URLSearchParams(window.location.search)
      const post = query.get('post')
      setSlug(post ? (/^\d+$/.test(post) ? 'feed-' + post : post) : null)
      setCategory(query.get('category')); setEditing(null)
    }
    window.addEventListener('popstate', restore)
    return () => window.removeEventListener('popstate', restore)
  }, [])
  const selectArticle = (next: string | null) => {
    const url = new URL(window.location.href)
    if (next) url.searchParams.set('post', next.replace(/^feed-/, ''))
    else url.searchParams.delete('post')
    window.history.pushState(window.history.state, '', url.pathname + url.search + url.hash)
    setSlug(next)
  }
  const selectCategory = (next: string | null) => {
    const url = new URL(window.location.href)
    if (next) url.searchParams.set('category', next)
    else url.searchParams.delete('category')
    url.searchParams.delete('post')
    window.history.pushState(window.history.state, '', url.pathname + url.search + url.hash)
    setCategory(next); setSlug(null)
  }
  useEffect(() => {
    if (article && !editing) document.title = article.title + ' — Soyverse'
    else document.title = 'Blog — Soyverse'
    return () => { document.title = 'Basement — Soyverse' }
  }, [article, editing])
  useLayoutEffect(() => {
    if (!slug || editing) return
    title.current?.focus({ preventScroll: true }); title.current?.closest('article')?.scrollIntoView({ block: 'start' })
  }, [slug, editing])
  useLayoutEffect(() => { if (editing) editor.current?.scrollIntoView({ block: 'start' }) }, [editing])
  useEffect(() => { if (!isAdmin) { setEditing(null); setPending(null); setAddingCategory(false) } }, [isAdmin])

  const back = () => {
    const previous = slug
    selectArticle(null); setMessage('')
    window.requestAnimationFrame(() => {
      const button = [...(list.current?.querySelectorAll<HTMLElement>('[data-slug]') ?? [])].find(el => el.dataset.slug === previous)
      button?.focus({ preventScroll: true }); button?.scrollIntoView({ block: 'nearest' })
    })
  }
  const create = (imported: boolean) => {
    if (!isAdmin || busyRef.current) return
    setEditing({ slug: 'post-' + Date.now().toString(36), imported }); setMessage('')
  }
  const save = async (name: string, body: string, kind: string, options: PublicationOptions) => {
    if (!isAdmin || !editing || busyRef.current) return false
    busyRef.current = true; setBusy(true)
    try {
      const existing = articles.find(entry => entry.slug === editing.slug)
      const saved = await onSavePost({
        ...existing, ...options, slug: existing?.slug ?? editing.slug,
        remoteAlias: existing?.remoteAlias ?? (existing?.remoteId ? undefined : editing.slug),
        title: name, body: [body], content: body, kind: kind || '未分类',
        number: existing?.number ?? '', year: existing?.year ?? String(new Date().getFullYear())
      })
      if (!saved) return false
      selectArticle(saved.slug); setEditing({ slug: saved.slug, imported: false })
      // New names entered in the editor are created by the existing feed API.
      void categories.refresh()
      return true
    } finally { busyRef.current = false; setBusy(false) }
  }
  const addCategory = async () => {
    if (!isAdmin || busyRef.current) return
    busyRef.current = true; setBusy(true)
    try {
      const saved = await categories.add(newCategory)
      if (saved) { selectCategory(saved.name); setNewCategory(''); setAddingCategory(false); setMessage('分类已保存。') }
    } finally { busyRef.current = false; setBusy(false) }
  }
  const confirm = async () => {
    if (!isAdmin || !pending || busyRef.current) return
    busyRef.current = true; setBusy(true)
    try {
      const ok = 'post' in pending ? await onDeletePost(pending.post) : await categories.remove(pending.category)
      if (!ok) { setMessage('操作失败，请检查登录权限和后台连接。'); return }
      if ('post' in pending) { if (slug === pending.post.slug) selectArticle(null); setMessage('文章已删除。') }
      else { selectCategory(null); setMessage('分类已删除，文章保留在“所有文章”及其他分类中。') }
      setPending(null)
    } finally { busyRef.current = false; setBusy(false) }
  }

  return <section className="basement-blog-archive" data-reading={reading} data-editing={Boolean(editing)} aria-label={text.all}>
    {!reading && !editing && <aside className="basement-blog-archive__directory">
      <BasementBranchedMenu key={activeCategory ?? '*'} items={menuItems} defaultOpen={0} defaultActive={activeCategory ?? '*'}
        color="var(--area-text)" accentColor="var(--area-accent)" lineColor="var(--area-edge)" className="basement-blog-archive__branched"
        onSelect={value => { selectCategory(value === '*' ? null : value); setMessage('') }} />
      {isAdmin && <div className="basement-blog-admin__category-controls">
        <button type="button" onClick={() => setAddingCategory(value => !value)}>{text.addCategory} +</button>
        {addingCategory && <form onSubmit={event => { event.preventDefault(); void addCategory() }}>
          <label>{text.name}<input autoFocus maxLength={40} value={newCategory} onChange={event => setNewCategory(event.target.value)} /></label>
          <button type="submit" disabled={busy || !newCategory.trim()}>保存分类</button>
        </form>}
        {categoryRecord && <button type="button" onClick={() => setPending({ category: categoryRecord })}>{text.deleteCategory} −</button>}
      </div>}
      {categories.error && <div role="status" className="basement-blog-admin__message">{categories.error}<button type="button" onClick={() => void categories.refresh()}>重试分类</button></div>}
    </aside>}
    <div className="basement-blog-archive__body">
      {message && <p role="status" className="basement-blog-admin__message">{message}</p>}
      {pending && isAdmin && <div className="basement-blog-admin__confirm" role="alert">
        <p>{'post' in pending ? `永久删除文章“${pending.post.title}”？不可撤销。` : `删除分类“${pending.category.name}”？仅移除分类关系，不会删除文章。`}</p>
        <button type="button" disabled={busy} onClick={() => void confirm()}>{text.confirm}</button>
        <button type="button" disabled={busy} onClick={() => setPending(null)}>{text.cancel}</button>
      </div>}
      {editing && isAdmin ? <div ref={editor} className="basement-blog-admin__editor">
        {editingPost?.remoteId && editingPost.content === undefined ? <div role="status">正在读取完整正文，请稍候…<button type="button" onClick={() => onLoadArticle(editingPost.remoteId!)}>重试读取</button><button type="button" onClick={() => setEditing(null)}>{text.cancel}</button></div> : <BasementTerminalEditor key={editing.slug} slug={editing.slug} post={editingPost}
          initialKind={activeCategory ?? ''} categoryNames={[...groups.keys()]} autoImport={editing.imported} appearance="blog" onSave={save}
          onClose={() => { setEditing(null); if (!slug) back() }} />}
      </div> : slug && !article ? <div role="status"><p>正在读取文章，或文章不存在 / 无权访问。</p><button type="button" onClick={() => onLoadArticle(slug.replace(/^feed-/, ''))}>重试</button><button type="button" onClick={back}>← {text.back}</button></div> : article ? <article className="basement-blog-archive__article">
        <button type="button" className="basement-blog-archive__back" onClick={back}>← {text.back}{activeCategory ? ` · ${activeCategory}` : ''}</button>
        <h2 ref={title} tabIndex={-1}>{article.title}</h2>
        <small>{article.number} / {articleCategories(article).join(' · ') || '未分类'} / {article.year}{article.draft ? ' / 草稿' : ''}</small>
        {article.content !== undefined ? <div className="basement-blog-archive__markdown"><BasementMarkdown content={article.content} /></div>
          : article.body.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
        {article.remoteId && article.content === undefined && <p role="status">正在读取正文…<button type="button" onClick={() => onLoadArticle(article.remoteId!)}>重试</button></p>}
      </article> : <>
        <div className="basement-blog-admin__toolbar">
          <h2>{activeCategory ?? text.all}</h2>
          {isAdmin && <div><button type="button" onClick={() => create(false)}>+ {text.add}</button><button type="button" onClick={() => create(true)}>↥ {text.import}</button></div>}
        </div>
        <div className="basement-blog-archive__posts" ref={list}>
          {visible.map(post => <div className="basement-blog-admin__row" key={post.slug}>
            <a data-slug={post.slug} href={'/?room=blog&post=' + encodeURIComponent(String(post.remoteId ?? post.slug))} onClick={event => {
              if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
              event.preventDefault(); selectArticle(post.slug)
            }}>
              <small>{post.number} / {articleCategories(post).join(' · ') || '未分类'} / {post.year}{post.draft ? ' / 草稿' : ''}</small>
              <strong>{post.title}</strong><span>↗</span>
            </a>
            {isAdmin && post.remoteId && <div className="basement-blog-admin__row-actions">
              <button type="button" disabled={busy} onClick={() => { if (post.content === undefined) onLoadArticle(post.remoteId!); setEditing({ slug: post.slug, imported: false }) }}>{text.edit}</button>
              <button type="button" disabled={busy} onClick={() => setPending({ post })}>{text.remove}</button>
            </div>}
          </div>)}
          {!visible.length && <p>{text.empty}</p>}
        </div>
      </>}
    </div>
  </section>
}
