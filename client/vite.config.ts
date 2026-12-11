import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react-swc'

export default defineConfig(({ mode, command }) => {
  const loaded = loadEnv(mode, process.cwd(), '')
  const env = Object.fromEntries(['API_URL', 'NAME', 'DESCRIPTION', 'AVATAR', 'PAGE_SIZE'].map(key => [key, process.env[key] ?? loaded[key] ?? '']))
  if (command === 'build' && mode !== 'development') {
    const api = new URL(env.API_URL || 'invalid:')
    if (api.protocol !== 'https:' || /^(localhost|127\.|\[::1\])/.test(api.hostname) || api.username || api.password)
      throw new Error('Production build requires an explicit public HTTPS API_URL (not localhost).')
  }
  return { define: { 'process.env': JSON.stringify(env) }, plugins: [react()] }
})
