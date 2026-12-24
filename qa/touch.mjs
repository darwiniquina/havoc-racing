// Plays the standalone file on an emulated phone using real multi-touch events.
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
mkdirSync('qa/sheet', { recursive: true })
const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
const errors = []
async function open(deviceScaleFactor) {
  const context = await browser.newContext({
    viewport: { width: 844, height: 390 },
    deviceScaleFactor,
    isMobile: true,
    hasTouch: true,
  })
  const page = await context.newPage()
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
  })
  const cdp = await context.newCDPSession(page)
  const tick = (n) => page.evaluate((n) => window.tick(n), n)
  const str = (sel) => page.locator(sel).textContent({ timeout: 2000 })
  const shot = (name) => page.screenshot({ path: `qa/sheet/touch-${name}.jpg`, quality: 88, type: 'jpeg' })
  const fingers = new Map()
  const send = (type) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...fingers].map(([id, p]) => ({ id, ...p })) })
  const centre = async (sel) => {
    const b = await page.locator(sel).boundingBox()
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
  }
  const down = async (id, at) => { fingers.set(id, at); await send('touchStart') }
  const move = async (id, at) => { fingers.set(id, at); await send('touchMove') }
  const up = async (id) => { fingers.delete(id); await send('touchEnd') }
  const tap = async (sel) => { await down(9, await centre(sel)); await up(9) }
  const tapButton = (id) => page.locator(`[data-action="${id}"]`).first().tap()

  /** Waits for a finger to reach the page, since the test drives the frame clock by hand. */
  const seen = (test) => page.waitForFunction(test, null, { polling: 20, timeout: 5000 })
  await page.goto(pathToFileURL('release/Havoc Racing v2.html').href)
  await page.waitForSelector('.home', { state: 'attached' })
  await tick(2)
  return { page, tick, str, shot, centre, down, move, up, tap, tapButton, seen }
}

/** Menus, button placement and the setting itself. */
async function layout() {
  const { page, tick, str, shot, tapButton } = await open(2)
  await shot('home')
  await tapButton('settings')
  assert.match(await str('[data-action="touch"]'), /Auto/)
  assert.match(await str('[data-action="quality"]'), /Low/)
  await shot('settings')
  await tapButton('back')
  await tapButton('mode5')
  await shot('setup')
  await tapButton('play')
  await tick(5)
  await shot('start')

  // Controls must stay on screen, clear of one another and big enough for a thumb.
  for (const size of [{ width: 844, height: 390 }, { width: 667, height: 375 }, { width: 1180, height: 820 }]) {
    await page.setViewportSize(size)
    const clash = await page.evaluate(() => {
      const list = [...document.querySelectorAll('.pad, .hud .pause, .items .item, .raceinfo, .dash, .map, .stick')]
      const boxes = list.map((el) => [el.className, el.getBoundingClientRect()])
      const bad = []
      boxes.forEach(([a, p], i) => {
        if (p.left < 0 || p.top < 0 || p.right > innerWidth || p.bottom > innerHeight) bad.push(a + ' off screen')
        if (/pad|item|pause/.test(a) && Math.min(p.width, p.height) < 38) bad.push(a + ' too small')
        for (const [b, q] of boxes.slice(i + 1)) {
          const round = /pad (?!quick)|stick/
          const apart = round.test(a) && round.test(b)
            ? Math.hypot(p.x + p.width / 2 - q.x - q.width / 2, p.y + p.height / 2 - q.y - q.height / 2) >= (p.width + q.width) / 2
            : p.right <= q.left || q.right <= p.left || p.bottom <= q.top || q.bottom <= p.top
          if (!apart) bad.push(a + ' over ' + b)
        }
      })
      return bad
    })
    await shot('layout-' + size.width)
    console.log(size.width, clash)
    assert.deepEqual(clash, [])
  }
  await page.setViewportSize({ width: 844, height: 390 })

  // Turning the phone upright pauses and shows the prompt.
  await page.setViewportSize({ width: 390, height: 844 })
  await tick(1)
  assert.ok(await page.locator('#rotate').isVisible())
  assert.match(await str('h2'), /Paused/)
  await shot('portrait')
  await page.setViewportSize({ width: 844, height: 390 })

  await tapButton('settings')
  await tapButton('touch') // Tapping the label side of a row steps back, from Auto to Off.
  assert.match(await str('[data-action="touch"]'), /Off/)
  await tapButton('back')
  await tapButton('resume')
  assert.equal(await page.locator('.pad').count(), 0)
}

/** Driving, tricks and drifting with several fingers. */
async function drive() {
  const { page, tick, str, shot, centre, down, move, up, tap, tapButton, seen } = await open(1)
  await tapButton('mode5')
  await tapButton('play')
  await tick(33)

  // Gas with one finger, then a backflip off the first ramp with stick and Trick together.
  await down(1, await centre('.gas'))
  await tick(1)
  for (let i = 0; i < 150 && !/Airborne/.test(await str('#callout')); i++) await tick(1)
  assert.match(await str('#callout'), /Airborne/)
  assert.ok(+(await str('#speed')) > 100)
  const thumb = { x: 150, y: 290 }
  await down(2, thumb)
  await move(2, { x: 154, y: 350 })
  await move(1, await centre('.trick')) // Slide from Gas to Trick without lifting.
  await seen(() => document.querySelector('.trick.down') && /\(.*, [4-9]\d/.test(document.querySelector('.stick i').style.transform))
  await tick(8)
  console.log('mid-air:', await str('#callout'))
  await shot('trick')
  await tick(3)
  await up(2)
  await up(1)
  await tick(16)
  console.log(await str('#callout'))
  assert.match(await str('#callout'), /Backflip/)

  // Drift alone keeps the car driving through a turn.
  await down(1, await centre('.gas'))
  await tick(15)
  await move(1, await centre('.drift'))
  await down(2, thumb)
  await move(2, { x: 220, y: 290 })
  await seen(() => document.querySelector('.drift.down') && /\([4-9]\d/.test(document.querySelector('.stick i').style.transform))
  await tick(5)
  await shot('drift')
  assert.match(await str('#callout'), /Drifting|charged/)

  // Pause has to work while other fingers are still down.
  await tap('.hud .pause')
  assert.match(await str('h2'), /Paused/)
  await shot('pause')
  await up(1)
  await up(2)
  await tapButton('resume')
  assert.equal(await page.locator('.down').count(), 0)
  await tick(30) // Lets any drift boost run out.
  const coasting = +(await str('#speed'))
  await tick(20)
  console.log('coasting', coasting, '->', await str('#speed'))
  assert.ok(+(await str('#speed')) < coasting, 'no button stays stuck after a pause')

}
try {
  await Promise.all([layout(), drive()])
  console.log('touch driving, tricks, pause, rotation and layout OK / errors', errors)
  assert.equal(errors.length, 0)
} finally {
  await browser.close()
}
