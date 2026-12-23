import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
const browser = await chromium.launch({ channel: 'msedge', headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  page.on('pageerror', (e) => console.log(e.stack))
  await page.goto(pathToFileURL('release/Havoc Racing v2.html').href)
  await page.waitForSelector('.home', { timeout: 30000 })
  const click = (id) => page.evaluate((id) => document.querySelector('[data-action="' + id + '"]').click(), id)
  console.log(
    await page.evaluate(() => {
      const gl = document.querySelector('canvas').getContext('webgl2')
      return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
    }),
  )
  await click('mode0')
  for (let track = 0; track < 6; track++) {
    await click('play')
    await page.keyboard.down('w')
    await page.waitForTimeout(3800)
    const result = await page.evaluate(async () => {
      const samples = [performance.now()]
      while (samples.at(-1) - samples[0] < 5000) {
        await new Promise((r) => requestAnimationFrame(r))
        samples.push(performance.now())
      }
      const times = samples.slice(1).map((n, i) => n - samples[i]).sort((a, b) => a - b)
      return {
        fps: Math.round((1000 * times.length) / (samples.at(-1) - samples[0])),
        median: +times[times.length >> 1].toFixed(1),
        p95: +times[Math.floor(0.95 * times.length)].toFixed(1),
        worst: +times.at(-1).toFixed(1),
      }
    })
    console.log('track', track, JSON.stringify(result))
    await page.keyboard.up('w')
    await page.keyboard.press('Escape')
    await click('quit')
    await click('mode0')
    await click('track')
  }
} finally {
  await browser.close()
}
