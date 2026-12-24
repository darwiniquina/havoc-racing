// Checks that the website build gives phones the small files and computers the full ones.
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import assert from 'node:assert/strict'
const server = await preview({ mode: 'site', build: { outDir: 'site' }, preview: { port: 4199 }, logLevel: 'error' })
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-unsafe-swiftshader'] })
async function load(options) {
  const page = await (await browser.newContext(options)).newPage()
  const files = [], errors = []
  page.on('pageerror', (e) => errors.push(e.stack))
  page.on('response', async (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
    files.push(r.body().then((b) => [r.url().split('/').pop(), b.length], () => ['', 0]))
  })
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('.home', { timeout: 30000 })
  const got = await Promise.all(files)
  assert.deepEqual(errors, [])
  return { page, names: got.map(([name]) => name), size: got.reduce((sum, [, n]) => sum + n, 0) / 1e6 }
}
try {
  const [phone, desktop] = await Promise.all([
    load({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true }),
    load({ viewport: { width: 1280, height: 720 } }),
  ])
  console.log('phone', phone.size.toFixed(1), 'MB / desktop', desktop.size.toFixed(1), 'MB before compression')
  assert.ok(phone.size < 10)
  assert.ok(desktop.size > phone.size + 10)
  assert.ok(![...phone.names, ...desktop.names].some((name) => name.endsWith('.ogg')), 'sound waits for the first tap')
  // The first tap starts sound, and only the menu song loads.
  const song = phone.page.waitForResponse((r) => /menu-.*\.ogg/.test(r.url()), { timeout: 10000 })
  await phone.page.locator('[data-action="mode0"]').tap()
  await song
  await phone.page.locator('[data-action="play"]').tap()
  await phone.page.waitForSelector('.pads', { state: 'attached', timeout: 15000 })
} finally {
  await browser.close()
  await server.close()
}
