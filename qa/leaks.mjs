// Counts live WebGL objects in the packaged game across repeated garage/race cycles, and captures cars, paints and tracks.
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { mkdirSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const shots = process.argv.includes('--shots')
if (shots) mkdirSync('qa/sheet', { recursive: true })
const browser = await chromium.launch({ channel: 'msedge', headless: true })
const errors = []
try {
  const page = await browser.newPage({ viewport: { width: 1152, height: 648 } })
  page.on('pageerror', (e) => errors.push(e.stack))
  await page.addInitScript(() => {
    const next = []
    let time = 0
    window.requestAnimationFrame = (cb) => next.push(cb)
    window.tick = (n) => {
      for (let i = 0; i < n; i++) {
        time = (time || performance.now()) + 100
        next.splice(0).forEach((fn) => fn(time))
      }
    }
    window.live = {}
    const p = WebGL2RenderingContext.prototype
    for (const k of ['Texture', 'Buffer', 'Framebuffer', 'Renderbuffer', 'VertexArray', 'Program']) {
      const set = new Set(), make = p['create' + k], drop = p['delete' + k]
      p['create' + k] = function () { const o = make.call(this); set.add(o); return o }
      p['delete' + k] = function (o) { set.delete(o); return drop.call(this, o) }
      Object.defineProperty(window.live, k, { enumerable: true, get: () => set.size })
    }
  })
  await page.goto(pathToFileURL('release/Havoc Racing v2.html').href)
  await page.waitForSelector('.home', { timeout: 30000, state: 'attached' })
  const tick = (n) => page.evaluate((n) => window.tick(n), n)
  const click = (id) => page.evaluate((id) => document.querySelector('[data-action="' + id + '"]').click(), id)
  const live = () => page.evaluate(() => ({ ...window.live }))
  const names = []
  const shot = async (n) => {
    if (!shots) return
    await tick(1)
    await page.screenshot({ path: `qa/sheet/${n}.jpg`, quality: 80 })
    names.push(n)
  }
  await tick(3)
  const cycle = async (label) => {
    await click('garage')
    await tick(2)
    for (let i = 0; i < 12; i++) { await click('car'); await tick(1); if (label === 0) await shot('car' + i) }
    for (let i = 0; i < 9; i++) { await click('paint'); await tick(1); if (label === 0) await shot('paint' + i) }
    await click('back')
    await click('mode0')
    for (let i = 0; i < 6; i++) {
      await click('play')
      await tick(5)
      if (label === 0) await shot('track' + i)
      await page.keyboard.press('Escape')
      await click('quit')
      await tick(2)
      await click('mode0')
      await click('track')
    }
    await click('back')
    await tick(2)
    return live()
  }
  const seen = []
  for (let i = 0; i < 4; i++) { seen.push(await cycle(i)); console.log(i, JSON.stringify(seen[i])) }
  if (names.length) {
    const p2 = await browser.newPage({ viewport: { width: 1536, height: 900 } })
    for (const g of ['car', 'paint', 'track']) {
      const set = names.filter((n) => n.startsWith(g))
      await p2.setContent('<body style="margin:0;display:grid;grid-template-columns:repeat(3,512px)">' + set.map((n) => `<img width=512 src="data:image/jpeg;base64,${readFileSync(`qa/sheet/${n}.jpg`).toString('base64')}">`).join(''))
      await p2.screenshot({ path: `qa/sheet/_${g}.jpg`, quality: 85, fullPage: true })
    }
  }
  console.log('errors', errors)
  assert.equal(errors.length, 0)
  for (const k in seen[3]) assert.ok(seen[3][k] <= seen[1][k], `${k} grows: ${seen.map((s) => s[k])}`)
  console.log('No growth')
} finally {
  await browser.close()
}
