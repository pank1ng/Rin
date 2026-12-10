import { describe, expect, test } from 'bun:test'
import { readEditorDraft } from '../src/components/basement/basement_editor_draft'
const initial = { title: '', body: '', kind: '', draft: true, listed: true, summary: '', tags: '' }
describe('tab-scoped editor recovery', () => {
  test('restores a valid draft without uploading', () => {
    Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: { getItem: () => JSON.stringify({ ...initial, body: '# unsaved' }) } })
    expect(readEditorDraft('user:1:new', initial)).toEqual({ value: { ...initial, body: '# unsaved' }, restored: true })
  })
  test('rejects invalid or inaccessible storage', () => {
    for (const result of ['{', 'null', '{"body":5}']) {
      Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: { getItem: () => result } })
      expect(readEditorDraft('key', initial).restored).toBe(false)
    }
    Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, get: () => { throw new Error('blocked') } })
    expect(readEditorDraft('key', initial).value).toEqual(initial)
    Reflect.deleteProperty(globalThis, 'sessionStorage')
  })
})
