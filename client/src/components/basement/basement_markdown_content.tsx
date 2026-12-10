import { useEffect, useRef } from 'react'
import { Markdown } from '../markdown'

export default function BasementMarkdownContent({ content }: { content: string }) {
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let active = true
    const element = root.current
    const nodes = element?.querySelectorAll<HTMLElement>('pre.mermaid_default,pre.mermaid_dark')
    if (nodes?.length) void import('mermaid').then(async ({ default: mermaid }) => {
      if (!active || !element?.isConnected) return
      mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'neutral' })
      await mermaid.run({ nodes, suppressErrors: true })
    }).catch(() => { /* Keep the source visible if diagram rendering is unavailable. */ })
    return () => { active = false }
  }, [content])
  return <div ref={root} className="toc-content"><Markdown content={content} safe /></div>
}
