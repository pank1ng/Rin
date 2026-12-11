// Plain Markdown import, never executes frontmatter, HTML or scripts.
export function markdownImport(filename: string, text: string) {
  if (!/\.(md|markdown)$/i.test(filename)) throw new Error('请选择 .md 或 .markdown 文件。')
  const content = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  if (content.includes('\0')) throw new Error('不是有效的 Markdown 文本文件。')
  if (!content.trim()) throw new Error('文件没有正文。')
  if (content.length > 512000) throw new Error('正文过长，请拆分为多篇文章。')
  const heading = /^#\s+(.+)$/m.exec(content)?.[1].trim()
  return { title: (heading || filename.replace(/\.(md|markdown)$/i, '')).slice(0, 100), content }
}
