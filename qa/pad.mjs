import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
const errors = []
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  page.on('pageerror', (e) => errors.push(e.stack))
  const calls = []
  page.on('request', (request) => {
    if (request.url().startsWith('http')) calls.push(request.url())
  })
  await page.addInitScript(() => {
    const pad = {
      id: 'Synthetic pad',
      connected: true,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
    }
    navigator.getGamepads = () => [pad, null, null, null]
    window.pad = pad
    const next = []
    let time = 0
    window.requestAnimationFrame = (cb) => next.push(cb)
    window.tick = (n) => {
      for (let i = 0; i < n; i++) {
        time = (time || performance.now()) + 100
        next.splice(0).forEach((fn) => fn(time))
      }
    }
  })
  const tick = (n) => page.evaluate((n) => window.tick(n), n)
  const tap = (i) =>
    page.evaluate((i) => {
      window.pad.buttons[i] = { value: 1, pressed: true }
      window.tick(1)
      window.pad.buttons[i] = { value: 0, pressed: false }
      window.tick(1)
    }, i)
  const click = (id) =>
    page.evaluate((id) => document.querySelector('[data-action="' + id + '"]').click(), id)
  const str = (sel) => page.locator(sel).textContent({ timeout: 2000 })
  await page.goto(pathToFileURL('release/Havoc Racing v2.html').href)
  await page.waitForSelector('.home', { state: 'attached' })
  await tick(2)
  await tap(13)
  await tap(13)
  assert.match(await str('.chosen'), /Stunt Challenge/i)
  await tap(0)
  await tap(0)
  await tick(30)
  await page.evaluate(() => {
    window.pad.buttons[0] = { value: 1, pressed: true }
    window.tick(50)
  })
  assert.ok(+(await str('#speed')) > 100)
  await tap(9)
  assert.match(await str('h2'), /Paused/)
  await tap(9)
  await page.evaluate(() => {
    for (let i = 0; i < 90 && !/Airborne/.test(document.querySelector('#callout')?.textContent ?? ''); i++) window.tick(1)
    window.pad.buttons[7] = { value: 1, pressed: true }
    window.pad.axes[1] = 1
    window.tick(11)
    window.pad.axes[1] = 0
    window.pad.buttons[7] = { value: 0, pressed: false }
    window.tick(16)
  })
  console.log(await str('#callout'))
  assert.match(await str('#callout'), /Backflip/)
  await page.evaluate(() => {
    window.pad.buttons[0] = { value: 0, pressed: false }
  })
  for (let j = 0; j < 12; j++) await tick(100)
  assert.match(await str('h2'), /Session results/i)
  assert.match(await str('.result'), /New stunt record/i)
  await tap(1)
  await click('settings')
  await click('controls')
  await click('tab')
  await click('preset')
  assert.match(await str('[data-action="preset"]'), /Modern/i)
  await click('back')
  await click('back')
  await click('mode4')
  await click('play')
  await page.evaluate(() => {
    window.pad.buttons[7] = { value: 1, pressed: true }
    window.peak = 0
    for (let i = 0; i < 90; i++) {
      window.tick(1)
      window.peak = Math.max(window.peak, +document.querySelector('#speed').textContent)
    }
  })
  // Peak speed, because the rival may land a weapon hit at any moment.
  assert.ok((await page.evaluate(() => window.peak)) > 100)
  console.log('controller navigation and throttles OK / external requests', calls.length, '/ errors', errors)
  assert.equal(calls.length, 0)
  assert.equal(errors.length, 0)
} finally {
  await browser.close()
}
