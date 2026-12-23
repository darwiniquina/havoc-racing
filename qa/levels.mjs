// Captures Gold and Fire drifts, combos, leaning landings and wipeouts from the dev build, where the race can be reached.
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdirSync } from 'node:fs'
mkdirSync('qa/sheet', { recursive: true })
const server = await createServer({ server: { port: 5199, strictPort: true }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--mute-audio'] })
const errors = []
try {
  const page = await browser.newPage({ viewport: { width: 1152, height: 648 } })
  page.on('pageerror', (e) => errors.push(e.stack))
  await page.route('**/src/main.ts*', async (route) => {
    const r = await route.fetch()
    await route.fulfill({ response: r, body: (await r.text()).replace('screen.start(race);', 'screen.start(race);window.race=race;') })
  })
  await page.addInitScript(() => {
    const next = []
    let time = 0
    window.requestAnimationFrame = (cb) => next.push(cb)
    window.tick = (n, ms = 25) => { for (let i = 0; i < n; i++) { time = (time || performance.now()) + ms; next.splice(0).forEach((fn) => fn(time)) } }
  })
  await page.goto('http://localhost:5199/')
  await page.waitForSelector('.home', { timeout: 60000, state: 'attached' })
  const tick = (n) => page.evaluate((n) => window.tick(n), n)
  const click = (id) => page.evaluate((id) => document.querySelector('[data-action="' + id + '"]').click(), id)
  const state = () => page.evaluate(() => ({ air: !!window.race.player.air, left: window.race.player.air?.left ?? 0, rest: window.race.player.rest?.tilt ?? 0, call: document.querySelector('#callout').textContent, name: document.querySelector('#boostname').textContent, v: document.querySelector('#speed').textContent }))
  const shot = async (n) => { await page.screenshot({ path: `qa/sheet/${n}.jpg`, quality: 85 }); console.log(n, JSON.stringify(await state())) }
  const until = async (test, max = 900) => { for (let i = 0; i < max; i++) { await tick(1); if (test(await state())) return } throw Error('Timed out') }
  const key = page.keyboard
  const start = async () => { await click('mode5'); await click('play'); await tick(125); await key.down('w') }
  const leave = async () => { for (const k of ['w', 'd', 'Space', 'Shift', 'ArrowDown', 'ArrowRight']) await key.up(k); await key.press('Escape'); await click('quit') }
  await click('controls'); await click('back')
  await start()
  await until((s) => s.air)
  await key.down('Shift'); await key.down('ArrowDown'); await key.down('ArrowRight')
  await tick(17); await shot('combo-air')
  await tick(22); await key.up('ArrowRight')
  await tick(24); await key.up('ArrowDown'); await key.up('Shift')
  await until((s) => !s.air); await shot('touch0')
  for (const i of [1, 2, 3]) { await tick(3); await shot('touch' + i) }
  await tick(30)
  await key.down('d'); await key.down('Space'); await tick(14)
  await page.evaluate(() => { window.race.player.drift.charge = 2.8 }); await tick(4); await shot('gold')
  await page.evaluate(() => { window.race.player.drift.charge = 6.6 }); await tick(4); await shot('fire-drift')
  await key.up('Space'); await tick(3); await key.up('d'); await tick(8); await shot('fire-boost')
  await leave(); await start()
  await until((s) => s.air)
  await key.down('Shift'); await key.down('ArrowDown'); await tick(76); await key.up('ArrowDown'); await key.up('Shift')
  await until((s) => !s.air); await shot('crash0')
  for (const i of [1, 2, 3, 4]) { await tick(9); await shot('crash' + i) }
  await click('pause').catch(() => {})
  console.log('errors', errors)
} finally {
  await browser.close()
  await server.close()
}
