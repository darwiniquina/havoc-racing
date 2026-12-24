// Captures candidate README screenshots from the dev build into qa/sheet. The game's own AI drives the player's car,
// so every frame is real gameplay. Usage: node qa/shots.mjs [menus|tracks|clip] ...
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
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', (e) => errors.push(e.stack))
  await page.route('**/src/main.ts*', async (route) => {
    const r = await route.fetch()
    let body = await r.text()
    body = swap(body, 'screen.resize(save.quality)', 'save.quality=2;window.save=save;screen.resize(2)')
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
  console.log('errors', errors)
} finally {
  await browser.close()
  await server.close()
}
