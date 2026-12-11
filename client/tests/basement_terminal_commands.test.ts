import { describe, expect, test } from 'bun:test'
import { BASEMENT_ARTICLES } from '../src/components/basement/basement_blog_content'
import { crtCssTransform, type ScreenQuad } from '../src/components/basement/basement_crt_projection'
import { terminalCommand } from '../src/components/basement/basement_terminal_commands'
import { TERMINAL_ROOT } from '../src/components/basement/basement_terminal_fs'

const run = (line: string, cwd = TERMINAL_ROOT) =>
  terminalCommand(line, cwd, ['home', 'blog', 'lab'], BASEMENT_ARTICLES)

describe('MACHINE virtual Linux commands', () => {
  test('relative, absolute and home paths resolve to virtual pages', () => {
    expect(run('cd ~/blog')).toEqual({ type: 'directory', directory: TERMINAL_ROOT + '/blog' })
    expect(run('cd ..', TERMINAL_ROOT + '/blog')).toEqual({ type: 'directory', directory: TERMINAL_ROOT })
    expect(run('xdg-open ../lab', TERMINAL_ROOT + '/blog')).toEqual({ type: 'directory', directory: TERMINAL_ROOT + '/lab' })
    expect(run('xdg-open memory-in-space.md', TERMINAL_ROOT + '/blog')).toEqual({ type: 'open', post: BASEMENT_ARTICLES[0] })
    expect(run('cat ~/blog/memory-in-space.md')).toMatchObject({ type: 'print', text: expect.stringContaining('把记忆放进空间') })
    expect(run('ls ~/blog')).toMatchObject({ type: 'print', text: expect.stringContaining('memory-in-space.md') })
  })

  test('uses the native spellings for color and editing', () => {
    expect(run('tput setaf 2')).toEqual({ type: 'color', theme: '2' })
    expect(run('tput sgr0')).toEqual({ type: 'color', theme: 'amber' })
    expect(run('tput setaf 99').type).toBe('print')
    expect(run('nano ~/blog/new-note.md')).toEqual({ type: 'edit', slug: 'new-note' })
  })

  test('quoted content and redirection are confined to virtual posts', () => {
    expect(run("printf '%s\\n' '# 标题' '正文 > 第二行' > ~/blog/new-note.md"))
      .toEqual({ type: 'write', slug: 'new-note', text: '# 标题\n正文 > 第二行\n', append: false })
    expect(run("echo '更多内容'>>new-note.md", TERMINAL_ROOT + '/blog'))
      .toEqual({ type: 'write', slug: 'new-note', text: '更多内容\n', append: true })
    expect(run("echo 'x' > /tmp/new-note.md").type).toBe('print')
    expect(run("cat ~/blog/memory-in-space.md > ~/blog/new-note.md").type).toBe('print')
    expect(run('ls; pwd').type).toBe('print')
    expect(run('xdg-open https://example.com').type).toBe('print')
  })
})

test('CRT projection geometrically settles to an untransformed viewport', () => {
  const quad: ScreenQuad = [[60, 30], [260, 40], [270, 150], [40, 170]]
  const matrix = crtCssTransform(quad, 300, 200, 0)
  const values = matrix.slice(9, -1).split(',').map(Number)
  const point = (x: number, y: number) => {
    const w = values[3] * x + values[7] * y + values[15]
    return [(values[0]*x + values[4]*y + values[12])/w, (values[1]*x + values[5]*y + values[13])/w]
  }
  for (const [[x, y], [expectedX, expectedY]] of [
    [[0, 0], quad[0]], [[300, 0], quad[1]], [[300, 200], quad[2]], [[0, 200], quad[3]]
  ] as const) {
    const [actualX, actualY] = point(x, y)
    expect(actualX).toBeCloseTo(expectedX)
    expect(actualY).toBeCloseTo(expectedY)
  }
  expect(crtCssTransform(quad, 300, 200, 1)).toBe('none')
})
