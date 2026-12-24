// Captures candidate README screenshots from the dev build into qa/sheet. The game's own AI drives the player's car,
// so every frame is real gameplay. The phone shots hand the car over to real touches first.
// Usage: node qa/shots.mjs [menus|tracks|clip|phone] ...
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdirSync } from 'node:fs'
const wanted = process.argv.slice(2)
const wants = (part) => !wanted.length || wanted.includes(part)
mkdirSync('qa/sheet/clip', { recursive: true })
const server = await createServer({ server: { port: 5198, strictPort: true }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--mute-audio'] })
const errors = []
const swap = (text, from, to) => {
  if (!text.includes(from)) throw Error('main.ts changed, missing: ' + from)
  return text.replace(from, to)
}
async function open(options, quality) {
  const page = await browser.newPage(options)
  page.on('pageerror', (e) => errors.push(e.stack))
  await page.route('**/src/main.ts*', async (route) => {
    const r = await route.fetch()
    let body = await r.text()
    body = swap(body, 'screen.resize(save.quality)', `save.quality=${quality};window.save=save;screen.resize(${quality})`)
    body = swap(body, 'screen.start(race);', 'screen.start(race);window.race=race;')
    body = swap(body, 'race.step(input.take())', 'race.step(window.auto?window.auto(race):input.take())')
    await route.fulfill({ response: r, body })
  })
  await page.addInitScript(() => {
    const next = []
    let time = 0
    window.requestAnimationFrame = (cb) => next.push(cb)
    window.tick = (n, ms = 25) => {
      for (let i = 0; i < n; i++) {
        time = (time || performance.now()) + ms
        next.splice(0).forEach((fn) => fn(time))
      }
    }
  })
  await page.goto('http://localhost:5198/')
  await page.waitForSelector('.home', { timeout: 60000, state: 'attached' })
  const tick = (n, ms) => page.evaluate(([n, ms]) => window.tick(n, ms), [n, ms])
  const click = (id) => page.evaluate((id) => document.querySelector('[data-action="' + id + '"]').click(), id)
  const shot = async (name) => {
    await page.screenshot({ path: `qa/sheet/${name}.png` })
    console.log(name)
  }
  const look = () =>
    page.evaluate(() => {
      const p = window.race.player
      return { air: !!p.air, left: p.air?.left ?? 0, drift: p.drift.stage, boost: p.boost, rank: window.race.rank, s: p.s, end: window.race.end }
    })
  await page.evaluate(async () => {
    const { driveAI } = await import('/src/rivals.ts')
    const { neutral } = await import('/src/data.ts')
    let u = neutral()
    let n = 0
    window.auto = (race) => {
      if (n++ % 4 === 0) u = driveAI(race, race.player)
      else u = { ...u, fire: -1 }
      return u
    }
  })
  const start = async (setup) => {
    await page.evaluate((setup) => Object.assign(window.save.setup, setup), setup)
    await click('mode0')
    await click('play')
    await tick(125)
  }
  const leave = async () => {
    await page.keyboard.press('Escape')
    await click('quit')
  }
  return { page, tick, click, shot, look, start, leave }
}
async function desktop() {
  const { page, tick, click, shot, look, start, leave } = await open({ viewport: { width: 1600, height: 900 } }, 2)
  if (wants('menus')) {
    await tick(40)
    await shot('home')
    await click('garage')
    await tick(10)
    await shot('garage')
    await click('back')
    await click('mode0')
    await tick(10)
    await shot('setup')
    await click('back')
  }
  const cars = [[0, 0], [1, 1], [10, 3], [7, 6], [11, 2], [9, 9]]
  if (wants('tracks'))
    for (let track = 0; track < 6; track++) {
      await start({ mode: 'Quick Race', track, car: cars[track][0], color: cars[track][1], difficulty: 2 })
      let kept = 0
      let quiet = 0
      for (let i = 0; i < 260 && kept < 10; i++) {
        await tick(6)
        const v = await look()
        if (v.end) break
        quiet--
        if (quiet > 0 || (!v.air && !v.drift && !v.boost && i % 22)) continue
        await shot(`track${track}-${kept++}-${v.air ? 'air' : v.drift ? 'drift' + v.drift : v.boost ? 'boost' : 'run'}`)
        quiet = 12
      }
      await leave()
    }
  if (wants('clip')) {
    await start({ mode: 'Quick Race', track: 4, car: 11, color: 2, difficulty: 2 })
    // Skip the run up to the first ramp, then record nine seconds at 20 frames per second.
    await tick(200)
    for (let i = 0; i < 180; i++) {
      await tick(2)
      await page.screenshot({ path: `qa/sheet/clip/${String(i).padStart(3, '0')}.jpg`, quality: 90 })
    }
    await leave()
  }
}
/** Drifts and tricks on a phone, played with touches from the moment the AI lets go. */
async function phone(track, car, color) {
  const phone = { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
  const { page, tick, shot, look, start } = await open(phone, 1)
  const cdp = await page.context().newCDPSession(page)
  const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  const middle = async (sel) => {
    const b = await page.locator(sel).boundingBox()
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
  }
  await start({ mode: 'Quick Race', track, car, color, difficulty: 1 })
  await page.evaluate(() => (window.ai = window.auto))
  let kept = 0
  for (let i = 0; i < 300 && kept < 5; i++) {
    await tick(5)
    const v = await look()
    if (v.end) break
    if (!v.drift && !(v.air && v.left > 0.9)) continue
    const side = await page.evaluate(() => Math.sign(window.race.player.drift.direction))
    const thumb = { id: 1, x: 118, y: 285 }
    const finger = { id: 2, ...(await middle(v.air ? '.trick' : '.drift')) }
    await touch('touchStart', [thumb, finger])
    await touch('touchMove', [v.air ? { ...thumb, x: 150, y: 325 } : { ...thumb, x: 118 + 40 * side }, finger])
    await page.waitForFunction(() => document.querySelectorAll('.down').length === 2, null, { polling: 20 })
    await page.waitForTimeout(60)
    await page.evaluate(() => (window.auto = undefined))
    await tick(v.air ? 14 : 10)
    await shot(`phone${track}-${kept++}-${v.air ? 'trick' : 'drift'}`)
    await touch('touchEnd', [])
    await page.evaluate(() => (window.auto = window.ai))
    await tick(60)
  }
}
try {
  const jobs = []
  if (['menus', 'tracks', 'clip'].some(wants)) jobs.push(desktop())
  if (wants('phone')) jobs.push(phone(2, 7, 6), phone(4, 11, 2), phone(5, 9, 9))
  await Promise.all(jobs)
  console.log('errors', errors)
} finally {
  await browser.close()
  await server.close()
}
