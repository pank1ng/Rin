import Editor, { loader } from '@monaco-editor/react'
import * as monaco from 'monaco-editor/esm/vs/editor/editor.api'
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker'
import 'monaco-editor/esm/vs/basic-languages/markdown/markdown.contribution'
import { useRef, useState } from 'react'
import { useColorMode } from '../utils/darkModeUtils'
import { Markdown } from './markdown'
import { client } from '../main'
import { headersWithAuth } from '../utils/auth'
import './markdown_editor.css'

// Bundle Monaco and its worker locally: no runtime CDN dependency.
self.MonacoEnvironment = { getWorker: () => new EditorWorker() }
loader.config({ monaco })

interface MarkdownEditorProps {
  content: string
  setContent: (content: string) => void
  placeholder?: string
  height?: string
  disabled?: boolean
}

export function MarkdownEditor({ content, setContent, placeholder = '> Write your content here...', height = '400px', disabled = false }: MarkdownEditorProps) {
  const colorMode = useColorMode()
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor>()
  const fileInput = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<'edit' | 'preview' | 'comparison'>('edit')
  const [uploading, setUploading] = useState(false)
  const uploadingRef = useRef(false)
  const [error, setError] = useState('')
  const upload = async (file: File) => {
    const editor = editorRef.current
    if (!editor || disabled || uploadingRef.current) return
    if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type) || file.size > 5 * 1024 * 1024) {
      setError('请选择 PNG、JPEG、GIF 或 WebP 图片，大小不超过 5 MB。'); return
    }
    uploadingRef.current = true; setUploading(true); setError('')
    try {
      const { data, error } = await client.storage.index.post({ key: file.name, file }, { headers: headersWithAuth(), fetch: { signal: AbortSignal.timeout(30000) } })
      if (error || !data || typeof data !== 'string') throw new Error('图片上传失败，请检查登录权限及存储服务后重试。')
      const url = new URL(data)
      if (!['https:', 'http:'].includes(url.protocol)) throw new Error('存储服务返回的图片地址不正确。')
      const selection = editor.getSelection()
      if (!selection || !editor.getModel()) throw new Error('编辑器已关闭，请重新插入图片。')
      editor.executeEdits('image-upload', [{ range: selection, text: `![${file.name.replace(/[[\]\n]/g, '')}](${url.href})\n` }])
    } catch (cause) { setError(cause instanceof Error ? cause.message : '图片上传失败，请重试。') }
    finally { uploadingRef.current = false; setUploading(false) }
  }
  return <div className="soy-markdown-editor">
    <div className="soy-markdown-editor__toolbar" role="toolbar" aria-label="Markdown 编辑工具">
      {([['edit', '编辑'], ['preview', '预览'], ['comparison', '对照']] as const).map(([mode, label]) =>
        <button type="button" key={mode} aria-pressed={preview === mode} onClick={() => setPreview(mode)}>{label}</button>)}
      <button type="button" disabled={disabled || uploading} onClick={() => fileInput.current?.click()}>上传图片</button>
      <input ref={fileInput} hidden type="file" accept="image/png,image/jpeg,image/gif,image/webp" onChange={event => {
        const file = event.target.files?.[0]; event.target.value = ''; if (file) void upload(file)
      }} />
      {uploading && <span role="status">上传中…</span>}
    </div>
    {error && <p role="alert">{error}</p>}
    <div className="soy-markdown-editor__panes" data-mode={preview}>
      <div hidden={preview === 'preview'} onDragOver={event => event.preventDefault()} onDrop={event => {
        if (!event.dataTransfer.files.length) return
        event.preventDefault(); void upload(event.dataTransfer.files[0])
      }} onPasteCapture={event => {
        if (!event.clipboardData.files.length) return
        event.preventDefault(); event.stopPropagation(); void upload(event.clipboardData.files[0])
      }}>
        <Editor onMount={editor => { editorRef.current = editor }} height={height} language="markdown" value={content}
          onChange={value => setContent(value ?? '')} theme={colorMode === 'dark' ? 'vs-dark' : 'light'}
          options={{ readOnly: disabled, wordWrap: 'on', fontSize: 14, lineNumbers: 'on', minimap: { enabled: false }, automaticLayout: true, scrollBeyondLastLine: false, fontFamily: 'ui-monospace, monospace', pasteAs: { enabled: false } }} />
      </div>
      <div className="soy-markdown-editor__preview" hidden={preview === 'edit'} style={{ height }}><Markdown safe content={content || placeholder} /></div>
    </div>
  </div>
}
