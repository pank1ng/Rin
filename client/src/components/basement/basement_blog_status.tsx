export type BlogStatusProps = {
  blogStatus: 'loading' | 'ready' | 'error'; blogError: string; onRefresh: () => void
}

export function BasementBlogStatus({ blogStatus, blogError, onRefresh }: BlogStatusProps) {
  if (blogStatus === 'ready' && !blogError) return null
  return <div className="basement-blog-status" role="status">
    <span>{blogError || (blogStatus === 'loading' ? '正在读取博客文章库…' : '文章服务暂不可用。')}</span>
    {blogStatus === 'error' && <small>下面的空间示例和旧浏览器草稿不是线上文章。</small>}
    {blogStatus !== 'loading' && <button type="button" onClick={onRefresh}>重新读取</button>}
  </div>
}
