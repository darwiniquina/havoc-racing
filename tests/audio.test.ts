import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { readdirSync } from 'node:fs'
import { AudioEngine, fader, revs } from '../src/audio'
import { fresh, restore, type Save } from '../src/save'

const started: string[] = []
/** Stands in for any Web Audio node, param or context the engine touches. */
function node(extra: Record<string, unknown> = {}): any {
  return new Proxy(extra, {
    get: (t, k: string) => {
      if (k in t) return t[k]
      if (k === 'then') return undefined
      if (k === 'connect') return (to: unknown) => to
      if (k.startsWith('create')) return () => node()
      if (/^(set|linear|exponential|cancel|stop|start|disconnect|resume|suspend)/.test(k)) return () => {}
      return (t[k] = node())
    },
  })
}
beforeEach(() => {
  started.length = 0
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  vi.stubGlobal('document', { addEventListener() {}, hidden: false })
  vi.stubGlobal('fetch', async (url: string) => ({ arrayBuffer: async () => url }))
  vi.stubGlobal('AudioContext', class {
    constructor() {
      return node({
        currentTime: 0, sampleRate: 100, state: 'running',
        decodeAudioData: async (url: string) => url,
        createBuffer: () => ({ getChannelData: () => new Float32Array(8) }),
        createBufferSource: () => { const n = node({ start: () => started.push(String(n.buffer)) }); return n },
      })
    }
  })
})
afterEach(() => vi.unstubAllGlobals())
const settle = () => new Promise((r) => setTimeout(r, 5))
const race = (lap: number, laps: number, index = 0): any => {
  const player = { lap, speed: 20, x: 0, z: 0, heading: 0, spec: { kind: 'Muscle' }, chassis: { rpm: 3000, slip: 0, shift: 0 }, drift: { stage: 2 } }
  return { player, laps, track: { index }, racers: [player] }
}
const songs = () => started.filter((s) => /song|final|menu/.test(s)).map((s) => s.match(/(\w+)\.ogg/)![1])

test('music follows the menu, the track, the final lap and back', async () => {
  const audio = new AudioEngine(fresh())
  audio.unlock()
  await settle()
  for (const lap of [1, 1, 2, 3, 3]) { audio.update(race(lap, 3, 4), 1); await settle() }
  audio.rest('pause')
  await settle()
  audio.rest('menu')
  await settle()
  audio.update(race(9, Infinity, 2), 1)
  await settle()
  expect(songs()).toEqual(['menu', 'song2', 'final', 'menu', 'song3'])
})
test('every cue plays a sound that ships with the game', async () => {
  const audio = new AudioEngine(fresh())
  audio.unlock()
  await settle()
  audio.update(race(1, 3), 1)
  const shipped = readdirSync('assets/audio')
  for (const cue of ['crash', 'hit', 'bump', 'blast', 'boost', 'land', 'jump', 'fire', 'shield', 'pickup', 'coin', 'lap', 'horn', 'nav', 'select', 'start', 'charge'] as const) {
    const before = started.length
    audio.play(cue)
    expect(started.length, cue).toBe(before + 1)
    expect(shipped).toContain(started.at(-1)!.match(/[\w-]+\.ogg/)![0])
  }
  const before = started.length
  audio.play('hit')
  expect(started.length, 'repeats inside the gap are dropped').toBe(before)
})
test('volume and engine curves stay in range', () => {
  expect(fader(10, 10)).toBe(1)
  expect(fader(0, 7)).toBe(0)
  expect(fader(7, 7)).toBe(1)
  for (const deep of [true, false]) expect(revs(7600, deep)).toBeGreaterThan(revs(900, deep))
  expect(revs(99999, true)).toBeLessThan(2.8)
})
test('old saves keep their music choice', () => {
  const { tune, effects, ...old } = fresh()
  expect(restore({ ...old, music: false } as unknown as Save).tune).toBe(0)
  expect(restore({ ...old, music: true } as unknown as Save).tune).toBe(tune)
  expect(restore({ ...fresh(), effects: 3, tune: 10 }).effects).toBe(3)
  expect(restore({ ...fresh(), effects: 11 }).effects).toBe(effects)
})
