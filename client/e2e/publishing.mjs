import puppeteer from 'puppeteer'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'

const root = process.env.PREVIEW_URL || 'http://127.0.0.1:4174', out = process.env.E2E_OUTPUT || '.codex-tmp/20261211-gap-fixes'
await fs.mkdir(out, { recursive: true })
let uploadFails = true
const browser = await puppeteer.launch({ headless: true, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] })
const errors = [], writes = []
const tags = [{ id: 1, name: '技术', feeds: 1 }, { id: 2, name: '收藏', feeds: 1 }]
const posts = [{ id: 31, alias: 'original', title: '原博客文章', summary: '原摘要', content: '# 原文\n\n**保持 Markdown 正文**', hashtags: [tags[0], tags[1]], draft: 0, listed: 1, createdAt: '2026-12-01T10:00:00Z' }]
posts.push({ ...posts[0], id: 41, alias: 'hidden-alias', title: '仅链接可读', content: '# Unlisted full article', listed: 0 })
let nextId = 42, nextTag = 3, failCategory = false
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
async function pageFor(viewport, token) {
  const page = await browser.newPage(); page.setDefaultTimeout(60000)
  await page.setViewport(viewport)
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
  page.on('pageerror', e => { errors.push(e.message); console.error('PAGEERROR:', e.message) })

  await page.deleteCookie({ name: 'token', url: root })
  if (token) await page.setCookie({ name: 'token', value: token, url: root })
  await page.setRequestInterception(true)
  page.on('request', async req => {
    try {
      const url = new URL(req.url()), method = req.method()
      if (url.origin === root || url.protocol === 'data:') return req.continue()
      const admin = req.headers().authorization === 'Bearer fake-admin'
      const reply = (data, status = 200) => req.respond({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': root, 'Access-Control-Allow-Headers': 'authorization,content-type', 'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS' }, body: JSON.stringify(data) })
      if (method === 'OPTIONS') return reply({})
      if (url.pathname.replace(/\/$/, '') === '/storage') return uploadFails ? reply('Upload failed', 500) : reply('https://images.test/picture.png')
      if (url.pathname === '/user/profile') return reply({ id: admin ? 1 : 2, username: admin ? 'Mock admin' : 'Reader', avatar: '', permission: admin })
      const path = url.pathname.replace(/\/$/, '')
      if (path === '/tag' || path.startsWith('/tag/')) {
        if (method === 'GET') return reply(tags)
        const body = req.postData() ? JSON.parse(req.postData()) : null
        writes.push({ path, method, admin, body })
        if (!admin || failCategory) { failCategory = false; return reply('Permission denied', 403) }
        if (method === 'POST') {
          const result = { id: nextTag++, name: body.name, feeds: 0 }
          tags.push(result); return reply(result)
        }
        const tag = tags.find(tag => tag.id === Number(path.split('/')[2]))
        tags.splice(tags.indexOf(tag), 1)
        posts.forEach(post => { post.hashtags = post.hashtags.filter(entry => entry.id !== tag.id) })
        return reply({ deletedId: tag.id })
      }
      if (path === '/feed' || path.startsWith('/feed/')) {
        const reference = decodeURIComponent(path.split('/')[2] || ''), id = Number(reference), post = posts.find(post => post.id === id || post.alias === reference)
        if (method === 'GET') {
          if (reference) return post ? reply(post) : reply('Not found', 404)
          const type = url.searchParams.get('type') ?? 'normal'
          return reply({ data: posts.filter(post => type === 'draft' ? admin && post.draft : type === 'unlisted' ? admin && !post.draft && !post.listed : !post.draft && post.listed).map(({ content, ...entry }) => entry), hasNext: false })
        }
        const body = req.postData() ? JSON.parse(req.postData()) : null
        writes.push({ path, method, admin, body })
        if (!admin) return reply('Permission denied', 403)
        if (method === 'POST') {
          const hashtags = body.tags.map(name => {
            let tag = tags.find(tag => tag.name === name)
            if (!tag) { tag = { id: nextTag++, name, feeds: 0 }; tags.push(tag) }
            return tag
          })
          const data = { ...body, draft: Number(body.draft), listed: Number(body.listed), hashtags, createdAt: body.createdAt || new Date().toISOString() }
          await sleep(120)
          if (id) { Object.assign(post, data); return reply('Updated') }
          const created = { ...data, id: nextId++ }; posts.push(created)
          return reply({ insertedId: created.id })
        }
        posts.splice(posts.indexOf(post), 1); return reply('Deleted')
      }
      return req.abort()
    } catch (error) { errors.push(error.message); if (!req.isInterceptResolutionHandled()) await req.abort() }
  })
  return page
}
async function click(page, text, selector = 'button') {
  await page.waitForSelector(selector)
  const found = await page.$$eval(selector, (els, text) => { const el = els.find(el => el.textContent.trim().includes(text)); if (!el) return false; el.click(); return true }, text)
  assert(found, 'Button not found: ' + text)
}
async function fill(page, selector, text) {
  await page.$eval(selector, (el, text) => {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, text); el.dispatchEvent(new Event('input', { bubbles: true }))
  }, text)
}
async function open(page) {
  await page.goto(root + '/?room=blog', { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('[data-slug="feed-31"]')
  await page.$eval('.basement-blog-archive', el => el.scrollIntoView({ block: 'start' }))
}
async function editBody(page, value) {
  await page.waitForSelector('.monaco-editor textarea')
  await page.click('.monaco-editor textarea')
  await page.keyboard.down('Control'); await page.keyboard.press('KeyA'); await page.keyboard.up('Control')
  await page.keyboard.sendCharacter(value)
}
try {
  const page = await pageFor({ width: 1280, height: 800 }, 'fake-admin')
  let beforeUnload = false
  page.on('dialog', async dialog => { if (dialog.type() === 'beforeunload') beforeUnload = true; await dialog.accept() })
  await page.goto(root + '/?room=blog&post=31', { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.basement-blog-archive__markdown strong')
  await click(page, '返回上一级', '.basement-blog-archive__back')
  assert(!new URL(page.url()).searchParams.has('post'))
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForSelector('[data-slug="feed-31"]')
  assert.equal(await page.$('.basement-blog-archive__back'), null)
  await click(page, '原博客文章', '[data-slug]')
  assert.equal(new URL(page.url()).searchParams.get('post'), '31')
  await page.goBack(); await page.waitForSelector('[data-slug="feed-31"]')
  await click(page, '新建文章', '.basement-blog-admin__toolbar button')
  await fill(page, '.soy-terminal__editor label:nth-of-type(1) input', 'UNSAVED TEST FIXTURE')
  await editBody(page, '# unsaved text\n\n**real preview**')
  await click(page, '预览', '.soy-markdown-editor__toolbar button')
  await page.waitForSelector('.soy-markdown-editor__preview strong')
  await click(page, '对照', '.soy-markdown-editor__toolbar button')
  assert(await page.$('.monaco-editor'))
  const input = await page.$('.soy-markdown-editor input[type="file"]')
  await fs.writeFile(out + '/test.png', Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a4lQAAAAASUVORK5CYII=', 'base64'))
  await input.uploadFile(out + '/test.png')
  await page.waitForSelector('.soy-markdown-editor [role="alert"]')
  await page.waitForFunction(() => [...document.querySelectorAll('.soy-markdown-editor button')].find(b => b.textContent === '上传图片')?.disabled === false)
  uploadFails = false
  await input.uploadFile(out + '/test.png')
  await page.waitForFunction(() => !document.querySelector('.soy-markdown-editor [role="alert"]'))
  await page.waitForFunction(() => [...document.querySelectorAll('.soy-markdown-editor button')].find(b => b.textContent === '上传图片')?.disabled === false)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.basement-blog-admin__toolbar')
  await click(page, '新建文章', '.basement-blog-admin__toolbar button')
  await page.waitForFunction(() => document.querySelector('.soy-terminal__editor label input')?.value === 'UNSAVED TEST FIXTURE')
  assert(beforeUnload, 'unsaved refresh must warn')
  await click(page, '预览', '.soy-markdown-editor__toolbar button')
  await page.waitForSelector('.soy-markdown-editor__preview strong')
  assert((await page.$eval('.soy-markdown-editor__preview', el => el.textContent)).includes('real preview'))
  await page.screenshot({ path: out + '/editor-desktop.jpg', type: 'jpeg', quality: 82 })
  await click(page, '^O 保存', '.soy-terminal__editor-actions button')
  await page.waitForFunction(() => document.querySelector('.soy-terminal__editor-bar')?.textContent === '编辑文章')
  assert.equal(writes.filter(w => w.method === 'POST' && w.path === '/feed').length, 1)
  const saved = posts.find(p => p.title === 'UNSAVED TEST FIXTURE')
  assert(saved.content.includes('real preview')); assert(saved.content.includes('https://images.test/picture.png'))
  assert.equal(saved.draft, 1)
  await page.setViewport({ width: 390, height: 844 })
  await page.screenshot({ path: out + '/editor-mobile.jpg', type: 'jpeg', quality: 82 })
  await page.close()
  const guest = await pageFor({ width: 1280, height: 800 })
  await guest.goto(root + '/feed/hidden-alias', { waitUntil: 'domcontentloaded' })
  await guest.waitForFunction(() => document.querySelector('.basement-blog-archive__markdown')?.textContent.includes('Unlisted full article'))
  assert((await guest.$eval('.basement-blog-archive__markdown', el => el.textContent)).includes('Unlisted full article'))
  await click(guest, '返回上一级', '.basement-blog-archive__back')
  await guest.waitForSelector('[data-slug="feed-31"]')
  assert.equal(await guest.$('[data-slug="feed-41"]'), null)
  assert.equal(await guest.$('.basement-blog-admin__toolbar button'), null)
  assert.deepEqual(errors, [])
  await fs.writeFile(out + '/browser-result.json', JSON.stringify({ status: 'PASS', beforeUnload, writes: writes.length, monaco: true, preview: true, imageFailureRecovery: true, draftRecovery: true, articleUrls: true, aliasUnlisted: true, errors }, null, 2))
  console.log('PASS: editor, upload retry, draft recovery, URL/back, alias/unlisted, guest permissions (mock APIs only)')
} catch (error) { for (const page of await browser.pages()) { if (page.url().startsWith(root)) { await page.screenshot({ path: out + '/failure.jpg', type: 'jpeg', quality: 75 }); console.error((await page.content()).slice(-1200)) } } throw error } finally { await browser.close() }

