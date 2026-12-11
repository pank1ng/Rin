import type { BasementArticle } from './basement_blog_content'
import {
  isAnsiColor, postSlugForPath, resolveTerminalPath, terminalTokens, TERMINAL_ROOT, type TerminalTheme
} from './basement_terminal_fs'

export const SHELL_HELP = String.raw`pwd                         当前目录
ls [目录]                   列目录
cd ~/blog                   进入博客目录；cd .. 返回上一级
xdg-open ~/blog/memory-in-space.md  打开文章
cat ~/blog/my-note.md       打印文章正文
nano ~/blog/my-note.md      管理员新建或编辑博客文章
echo '一段正文' >> ~/blog/my-note.md
printf '%s\n' '# 标题' '正文' > ~/blog/my-note.md
tput setaf 2               绿色；3 黄、6 青、7 灰白
tput sgr0                  恢复琥珀色
clear                      清屏
exit                       返回 3D 地下室

使用 ↑ / ↓ 调出历史。在 nano 中 Ctrl+O 保存到博客文章库，Ctrl+X 退出。写入需要 GitHub 管理员权限。`

export type ShellResult =
  | { type: 'print'; text: string }
  | { type: 'directory'; directory: string }
  | { type: 'open'; post: BasementArticle }
  | { type: 'edit'; slug: string }
  | { type: 'write'; slug: string; text: string; append: boolean }
  | { type: 'color'; theme: TerminalTheme }
  | { type: 'clear' | 'exit' }

export function terminalCommand(line: string, cwd: string, directories: readonly string[], posts: readonly BasementArticle[],
  readme: (directory: string) => string = () => ''): ShellResult {
  const print = (text: string): ShellResult => ({ type: 'print', text })
  const tokens = terminalTokens(line)
  if (!tokens) return print('sh: unsupported syntax or unclosed quote')
  const redirect = tokens.findIndex(token => token.operator)
  const [cmd, ...args] = (redirect === -1 ? tokens : tokens.slice(0, redirect)).map(token => token.text)
  const arg = args[0]
  const usage = (value: string) => print('usage: ' + value)
  const isDirectory = (path: string) => path === TERMINAL_ROOT || directories.some(dir => path === TERMINAL_ROOT + '/' + dir)
  const locate = (path: string) => resolveTerminalPath(path, cwd)
  if (redirect !== -1 && cmd !== 'echo' && cmd !== 'printf') return print('sh: redirection is available only for echo and printf')
  if (cmd === 'echo' || cmd === 'printf') {
    let stdout = args.join(' ') + '\n'
    if (cmd === 'printf') {
      if (arg !== '%s\\n' && arg !== '%s') return usage("printf '%s\\n' [text ...]")
      stdout = args.slice(1).map(value => value + (arg === '%s\\n' ? '\n' : '')).join('')
    }
    if (redirect === -1) return print(stdout)
    const op = tokens[redirect].text
    const target = tokens[redirect + 1]
    if (!target || target.operator || redirect + 2 !== tokens.length) return print('sh: expected a single output file')
    const path = locate(target.text)
    const slug = postSlugForPath(path)
    return slug && path.endsWith('.md') ? { type: 'write', slug, text: stdout, append: op === '>>' }
      : print('sh: can only write to ~/blog/<slug>.md')
  }
  if (!cmd || cmd === 'help') return print(cmd ? SHELL_HELP : '')
  if (cmd === 'pwd') return args.length ? usage('pwd') : print(cwd)
  if (cmd === 'clear' || cmd === 'exit') return args.length ? usage(cmd) : { type: cmd }
  if (cmd === 'tput') {
    if (args.length === 1 && arg === 'sgr0') return { type: 'color', theme: 'amber' }
    if (args.length === 2 && arg === 'setaf' && isAnsiColor(args[1])) return { type: 'color', theme: args[1] }
    return usage('tput setaf 0–7 | tput sgr0')
  }
  if (cmd === 'cd' || cmd === 'ls') {
    if (args.length > 1) return usage(cmd + ' [directory]')
    const path = arg ? locate(arg) : cmd === 'cd' ? TERMINAL_ROOT : cwd
    if (!isDirectory(path)) return print(cmd + ': ' + path + ': No such directory')
    if (cmd === 'cd') return { type: 'directory', directory: path }
    return print(path === TERMINAL_ROOT ? ['README.md', ...directories.map(dir => dir + '/')].join('  ')
      : path === TERMINAL_ROOT + '/blog' ? ['README.md', ...posts.map(post => post.slug + '.md')].join('\n') : 'README.md')
  }
  if (cmd === 'cat' || cmd === 'xdg-open' || cmd === 'nano') {
    if (args.length !== 1 || !arg) return usage(cmd + ' <path>')
    const path = locate(arg)
    if (cmd === 'xdg-open' && isDirectory(path)) return { type: 'directory', directory: path }
    if (cmd === 'cat' && path.endsWith('/README.md') && isDirectory(path.slice(0, -10))) return print(readme(path.slice(0, -10)))
    const slug = postSlugForPath(path)
    const post = posts.find(entry => entry.slug === slug)
    if (cmd === 'nano') {
      if (!slug || !path.endsWith('.md')) return usage('nano ~/blog/<slug>.md')
      return { type: 'edit', slug }
    }
    if (!post) return print(cmd + ': ' + path + ': No such file')
    return cmd === 'cat' ? print('# ' + post.title + (post.body.length ? '\n\n' + post.body.join('\n\n') : '')) : { type: 'open', post }
  }
  return print(cmd + ': command not found. Type help.')
}
