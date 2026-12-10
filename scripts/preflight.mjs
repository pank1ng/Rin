import fs from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const root = fileURLToPath(new URL('..', import.meta.url)), out = path.join(root, '.codex-tmp/release-manifest.json')
const digest = data => crypto.createHash('sha256').update(data).digest('hex')
const tracked = new Set(execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8', cwd: root }).split('\0').filter(Boolean))
const paths = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { encoding: 'utf8', cwd: root }).split('\0').filter(Boolean)
const allowed = paths.filter(file => tracked.has(file) || /^(client\/(src|public|tests|e2e)\/|server\/(src|integration|sql)\/|scripts\/|\.github\/workflows\/)/.test(file) || /^(package.json|bun.lockb|turbo.json|client\/(package.json|vite.config.ts|tsconfig.*json|index.html)|server\/(package.json|tsconfig.json))$/.test(file))
const source = []
for (const file of allowed) {
  if (/(^|\/)(node_modules|dist|\.env[^/]*)(\/|$)/.test(file)) continue
  try { const data = await fs.readFile(path.join(root, file)); source.push({ file, bytes: data.length, sha256: digest(data), tracked: tracked.has(file) }) } catch (e) { if (e.code !== 'ENOENT') throw e }
}
async function walk(dir) {
  const result = []
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name)
    if (entry.isDirectory()) result.push(...await walk(file))
    else result.push(file)
  }
  return result
}
const build = [], failures = []
for (const file of await walk(path.join(root, 'client/dist'))) {
  const data = await fs.readFile(file), relative = path.relative(root, file).split(path.sep).join('/')
  if (/\.(js|html|json)$/.test(file) && /BUILD_SENTINEL_MUST_NOT_APPEAR|S3_SECRET_ACCESS_KEY|RIN_GITHUB_CLIENT_SECRET|JWT_SECRET|http:\/\/(localhost|127\.0\.0\.1):3001/.test(data.toString())) failures.push(relative)
  build.push({ file: relative, bytes: data.length, sha256: digest(data) })
}
if (!source.some(f => f.file.startsWith('client/public/basement/'))) throw new Error('Missing 3D scene assets')
await fs.mkdir(path.dirname(out), { recursive: true })
await fs.writeFile(out, JSON.stringify({ head: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', cwd: root }).trim(), source, build, failures }, null, 2))
console.log(JSON.stringify({ sourceFiles: source.length, untrackedReleaseFiles: source.filter(f => !f.tracked).length, buildFiles: build.length, manifest: out, failedFiles: failures.length }))
if (failures.length) throw new Error('Build safety scan failed; see manifest (no secret values printed).')
