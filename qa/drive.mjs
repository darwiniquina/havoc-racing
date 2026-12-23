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
  const page = await browser.newPage({ viewport: { width: 1152, height: 648 } })
  page.on('pageerror', (e) => {
    console.log(e)
    errors.push(e)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 200))
  })
  await page.addInitScript(() => {
    const next = []
    let time = 0
    window.requestAnimationFrame = (cb) => next.push(cb)
    window.tick = (n, ms = 100) => {
      for (let i = 0; i < n; i++) {
        time = (time || performance.now()) + ms
        next.splice(0).forEach((fn) => fn(time))
      }
    }
  })
  const tick = (n) => page.evaluate((n) => window.tick(n), n)
  const click = (id) =>
    page.evaluate((id) => document.querySelector('[data-action="' + id + '"]').click(), id)
  const shot = async (name) => {
    await tick(1)
    await page.waitForTimeout(120)
    await page.screenshot({ path: 'qa/' + name + '.jpg', quality: 87 })
  }
  const str = async (sel) => page.locator(sel).textContent({ timeout: 2500 })
  const key = page.keyboard
  await page.goto(pathToFileURL('release/Havoc Racing v2.html').href)
  await page.waitForSelector('.home', { timeout: 10000, state: 'attached' })
  await tick(2)
  await click('garage')
  await click('car')
  await click('paint')
  await click('choose')
  console.log('Equipped', await str('.vehicle b'))
  await page.reload()
  await page.waitForSelector('.home', { timeout: 10000, state: 'attached' })
  assert.equal(await str('.vehicle b'), 'Kestrel')
  await click('garage')
  await click('car')
  await click('car')
  for (let i = 0; i < 9; i++) await click('car')
  await click('choose')
  assert.equal(await str('.vehicle b'), 'Outlaw')
  await click('controls')
  await click('bind0')
  await key.press('p')
  await click('back')
  await click('mode5')
  await click('play')
  await key.down('p')
  await tick(88)
  console.log('speed', await str('#speed'))
  await shot('approach')
  // Hold the throttle until the car leaves the ramp.
  for (let i = 0; i < 60 && !/Airborne/.test(await page.evaluate(() => document.querySelector('#callout')?.textContent ?? '')); i++) await tick(1)
  await key.down('Shift')
  await key.down('ArrowDown')
  await tick(5)
  await shot('flip')
  await tick(6)
  await key.up('ArrowDown')
  await key.up('Shift')
  await tick(15)
  await shot('land')
  assert.match(await str('#callout'), /Backflip.*Perfect/)
  console.log('trick', await str('#callout'))
  await tick(10)
  await key.down('d')
  await key.down('Space')
  await tick(6)
  assert.match(await str('#callout'),/Blue charged/)
  await tick(6)
  assert.match(await str('#callout'),/Orange charged/)
  await tick(5)
  await shot('slide')
  assert.match(await str('#callout'),/Purple charged/)
  const entry=Number(await str('#speed'))
  await key.up('Space')
  await tick(1)
  assert.match(await str('#callout'), /Purple turbo.*boost/)
  await key.up('d')
  await tick(3)
  assert.ok(Number(await str('#speed'))>entry+15)
  await shot('boost')
  console.log('drift', await str('#callout'))
  await key.up('p')
  await key.press('Escape')
  await click('finish')
  await shot('result')
  await click('quit')
  await click('controls')
  await click('resetKeys')
  await click('back')
  assert.match(await str('.credits'), /[1-9][0-9]* CR/)
  console.log('progress', await str('.credits'))
  await click('mode0')
  await click('play')
  await tick(35)
  await key.press('Escape')
  await click('again')
  await tick(4)
  await key.press('Escape')
  await click('quit')
  await click('mode1')
  await click('play')
  await tick(3)
  await key.press('Escape')
  await click('quit')
  await click('mode1')
  assert.match(await str('[data-action="play"]'), /Continue cup/i)
  await click('restartCup')
  await click('confirmCup')
  assert.match(await str('[data-action="play"]'), /Start race/i)
  console.log('OK', errors.length)
  assert.equal(errors.length, 0)
} finally {
  await browser.close()
}
