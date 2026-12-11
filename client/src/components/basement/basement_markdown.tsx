import { lazy, Suspense } from 'react'

const Content = lazy(() => import('./basement_markdown_content'))
export function BasementMarkdown({ content }: { content: string }) {
  return <Suspense fallback={<p role="status">正在排版文章…</p>}><Content content={content} /></Suspense>
}
