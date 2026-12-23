// Records what the packaged game really sends to the speakers and checks its loudness.
// usage: node qa/sound.mjs [game.html] [volume 0-10]
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const file = process.argv[2] ?? 'release/Havoc Racing v2.html'
const volume = Number(process.argv[3] ?? process.env.VOLUME ?? 10)
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--mute-audio'] })
const errors = []
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  page.on('pageerror', (e) => errors.push(e.stack))
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && /[Ss]o(und|ng)/.test(m.text()) && errors.push(m.text()))
  await page.addInitScript(() => {
    const link = AudioNode.prototype.connect
    window.tape = []
    AudioNode.prototype.connect = function (to, ...rest) {
      if (this.context instanceof AudioContext && to === this.context.destination && !this.taped) {
        const p = this.context.createScriptProcessor(4096, 2, 2)
        this.taped = p
        window.rate = this.context.sampleRate
        p.onaudioprocess = (e) => window.tape.push([e.inputBuffer.getChannelData(0).slice(), e.inputBuffer.getChannelData(1).slice()])
        link.call(this, p)
        link.call(p, this.context.destination)
      }
      return link.call(this, to, ...rest)
    }
  })
  await page.goto(pathToFileURL(file).href)
  await page.waitForSelector('.home', { timeout: 30000, state: 'attached' })
  const click = (id) => page.evaluate((id) => document.querySelector('[data-action="' + id + '"]').click(), id)
  // Loudest 400 ms and average in LUFS (BS.1770 filters at any sample rate), plus the sample peak.
  const measure = (label) =>
    page.evaluate(async (label) => {
      const parts = window.tape.splice(0)
      const n = parts.length * 4096
      if (!n) return { label, seconds: 0 }
      const off = new OfflineAudioContext(2, n, window.rate)
      const buf = off.createBuffer(2, n, window.rate)
      let peak = 0
      parts.forEach((p, i) => p.forEach((d, ch) => { buf.getChannelData(ch).set(d, i * 4096); for (const v of d) peak = Math.max(peak, Math.abs(v)) }))
      const src = off.createBufferSource(), shelf = off.createBiquadFilter(), hp = off.createBiquadFilter()
      src.buffer = buf
      Object.assign(shelf, { type: 'highshelf' }); shelf.frequency.value = 1500; shelf.gain.value = 4
      Object.assign(hp, { type: 'highpass' }); hp.frequency.value = 38; hp.Q.value = -6
      src.connect(shelf).connect(hp).connect(off.destination); src.start()
      const out = await off.startRendering()
      const w = Math.round(window.rate * 0.4), blocks = []
      for (let i = 0; i + w <= n; i += w >> 2) {
        let s = 0
        for (const ch of [0, 1]) { const d = out.getChannelData(ch); for (let j = i; j < i + w; j++) s += d[j] * d[j] }
        blocks.push(s / w)
      }
      const lufs = (v) => +(10 * Math.log10(v + 1e-12) - 0.69).toFixed(1)
      const sorted = [...blocks].sort((a, b) => a - b)
      return { label, seconds: +(n / window.rate).toFixed(1), average: lufs(blocks.reduce((a, b) => a + b, 0) / blocks.length), typical: lufs(sorted[sorted.length >> 1]), loudest: lufs(sorted.at(-1)), peak: +(20 * Math.log10(peak + 1e-9)).toFixed(1) }
    }, label)
  await page.mouse.click(5, 5)
  await click('settings')
  for (let i = 6; i < volume; i++) { await page.locator('[data-action="level"]').focus(); await page.keyboard.press('ArrowRight') }
  console.log('Volume', (await page.locator('[data-action="level"]').textContent()).trim())
  await click('back')
  await page.waitForTimeout(3500)
  const results = [await measure('menu')]
  await click('mode0')
  await click('play')
  await page.waitForTimeout(3800)
  results.push(await measure('countdown'))
  await page.keyboard.down('ArrowUp')
  for (let i = 0; i < 8; i++) {
    const side = i % 2 ? 'ArrowLeft' : 'ArrowRight'
    await page.waitForTimeout(1200)
    await page.keyboard.down('Space')
    await page.keyboard.down(side)
    await page.waitForTimeout(1100)
    await page.keyboard.up('Space')
    await page.keyboard.up(side)
    for (const k of ['z', 'x', 'c', 'h']) await page.keyboard.press(k)
  }
  results.push(await measure('race'))
  await page.keyboard.press('Escape')
  await page.waitForTimeout(2500)
  results.push(await measure('pause'))
  console.table(results)
  if (process.argv[2] === undefined) {
    assert.deepEqual(errors, [])
    for (const r of results) assert(r.peak <= -5.9, `${r.label} passed the ceiling: ${r.peak} dB`)
    assert(results[0].loudest > -45 && results[2].average > -40, 'Silent output')
  } else console.log(errors)
} finally {
  await browser.close()
}
