// Flies many different jumps and checks that the car never snaps, whips or unwinds, then drives far past normal speed.
import { beforeAll, expect, it } from 'vitest'
import RAPIER from '@dimforge/rapier3d-compat'
import { Race, dt } from '../src/race'
import { neutral, wrap, type Controls, type Setup } from '../src/data'
import { driveAI } from '../src/rivals'
import { levelFor, tier } from '../src/stunts'
const base: Setup = { mode: 'Free Ride', track: 0, reverse: false, car: 0, color: 0, difficulty: 1, weapons: false, catchup: false }
beforeAll(async () => { await RAPIER.init() })
type Q = number[]
const between = (a: Q, b: Q) => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3])))
const deg = (r: number) => Math.round(r * 57.3)
type Move = [until: number, input: Partial<Controls>]
function fly(moves: Move[], car = 0) {
  const r = new Race({ ...base, car }), p = r.player
  let t = 0, last: Q | null = null, y = 0, step = 0, whip = 0, back = 0, hop = 0, landed = 0, tilt = 0, quality = ''
  let name = '', level = 0
  while (r.clock < 30 && landed < 3) {
    const m = p.air ? moves.find(([u]) => t < u) : undefined
    r.step({ ...neutral(), throttle: 1, stunt: !!m, ...(m?.[1] ?? {}) })
    const a = p.air?.attitude ?? p.rest
    if (p.air) {
      t += dt
      name = p.air.name
      level = levelFor(p.air.complexity)
      if (!moves.some(([u]) => t < u)) {
        whip = Math.max(whip, a!.spin)
        const n = Math.hypot(...p.air.arc)
        if (n > 0.7) back = Math.max(back, -(a!.w[0] * p.air.arc[0] + a!.w[1] * p.air.arc[1] + a!.w[2] * p.air.arc[2]) / n)
      }
      tilt = a!.misalignment
    } else if (t) {
      if (!landed) quality = r.notice?.text === 'Wipeout' ? 'Crash' : (r.notice?.detail.split(' ')[0] ?? '-')
      landed += dt
    }
    const q: Q = a?.q ?? [0, 0, 0, 1]
    const centre = p.y + (p.rest && !p.air ? p.rest.reach : 0.7)
    if (t && last) { step = Math.max(step, between(last, q)); if (landed && landed < 1.5) hop = Math.max(hop, Math.abs(centre - y)) }
    last = q
    y = centre
  }
  const upright = !p.rest
  r.free()
  return { name, level: level ? tier(level).name : '-', quality, air: t, tilt: deg(tilt), step: deg(step / dt), whip: deg(whip), back: deg(back), hop, upright }
}
it('90 single-hold jumps and mixed combos rotate and land as one solid body', () => {
  const rows: Record<string, unknown>[] = []
  const inputs: [string, Partial<Controls>][] = [['back', { pitch: -1 }], ['roll', { roll: 1 }], ['spin', { yaw: 1 }], ['back+roll', { pitch: -1, roll: 1 }], ['back+spin', { pitch: -1, yaw: 1 }], ['all', { pitch: -1, roll: 1, yaw: 1 }]]
  for (const [input, u] of inputs) for (let i = 0; i < 15; i++) rows.push({ input, hold: +(0.3 + i * 0.15).toFixed(2), ...fly([[0.3 + i * 0.15, u]]) })
  for (const car of [0, 2, 11]) {
    rows.push({ input: 'back>roll car' + car, hold: 0, ...fly([[1, { pitch: -1 }], [1.75, { roll: 1 }]], car) })
    rows.push({ input: 'cork>back car' + car, hold: 0, ...fly([[0.95, { pitch: -1, roll: 1 }], [1.8, { pitch: -1 }]], car) })
    rows.push({ input: 'rodeo>cork car' + car, hold: 0, ...fly([[0.9, { pitch: -1, roll: 1, yaw: 1 }], [1.8, { pitch: 1, roll: 1 }]], car) })
  }
  if (process.env.SHOW) console.log(rows.map((r) => Object.values(r).map((v) => (typeof v === 'number' ? +v.toFixed(2) : v)).join(' | ')).join('\n'))
  const count = (k: string, v: unknown) => rows.filter((r) => r[k] === v).length
  console.log({ perfect: count('quality', 'Perfect'), clean: count('quality', 'Clean'), rough: count('quality', 'Rough'), crash: count('quality', 'Crash'), plain: count('quality', '-'),
    fastestTurn: Math.max(...rows.map((r) => r.step as number)), fastestAfterRelease: Math.max(...rows.map((r) => r.whip as number)), fastestUnwind: Math.max(...rows.map((r) => r.back as number)), biggestHop: Math.max(...rows.map((r) => r.hop as number)) })
  for (const r of rows) {
    const at = JSON.stringify(r)
    expect(r.step as number, at).toBeLessThan(560)
    expect(r.back as number, at).toBeLessThan(215)
    expect(r.hop as number, at).toBeLessThan(0.25)
    expect(r.upright, at).toBe(true)
  }
}, 60000)
it('stays on every circuit at extreme boost levels', () => {
  const out: string[] = []
  for (let track = 0; track < 6; track++) for (const reverse of [false, true]) for (const stage of [5, 14]) {
    const r = new Race({ ...base, track, reverse, car: 11 }), p = r.player
    let top = 0, falls = 0, crashes = 0, hits = 0, was = 0, u = neutral(), flying = 0
    for (let i = 0; i < 50 / dt; i++) {
      if (!(i % 4)) u = driveAI(r, p)
      u.throttle = 1; u.brake = 0
      if (!p.air) { p.boost = 9; p.chassis.release(stage) }
      const before = p.s
      r.step(u)
      top = Math.max(top, p.speed)
      flying = Math.max(flying, p.air?.elapsed ?? 0)
      if (p.hit && !was) hits++
      was = p.hit
      if (p.tumbling && p.stun > 1.14) crashes++
      if (Math.abs(p.s - before) > 6) falls++
      const [lo, hi] = r.track.bounds(wrap(p.s, r.track.length))
      expect(Number.isFinite(p.speed + p.x + p.y + p.z + p.s)).toBe(true)
      expect(p.lane).toBeGreaterThan(lo - 3); expect(p.lane).toBeLessThan(hi + 3)
    }
    out.push(`track ${track}${reverse ? 'R' : ' '} ${tier(stage).name}: top ${(top * 3.6).toFixed(0)} km/h, ${(p.s / r.track.length).toFixed(1)} laps in 50 s, longest jump ${flying.toFixed(1)} s, hits ${hits}, crashes ${crashes}, skips ${falls}`)
    expect(falls).toBe(0)
    expect(p.s).toBeGreaterThan(r.track.length)
    r.free()
  }
  console.log(out.join('\n'))
}, 60000)
it('reports how high a drift can climb on each circuit', () => {
  const out: string[] = []
  for (let track = 0; track < 6; track++) {
    const r = new Race({ ...base, track, car: 0 }), p = r.player
    let best = 0, u = neutral()
    for (let i = 0; i < 100 / dt; i++) {
      if (!(i % 4)) {
        u = driveAI(r, p)
        const here = r.track.at(wrap(p.s + 14, r.track.length)).turn
        if (Math.abs(here) > 0.004 || p.drift.direction) { u.drift = !p.drift.direction || p.drift.direction * here > -0.004; if (!p.drift.direction) u.steer = Math.sign(here) * 0.5 }
        u.throttle = Math.max(u.throttle, 0.5)
      }
      r.step(u)
      best = Math.max(best, p.drift.stage)
    }
    out.push(`track ${track}: ${best ? tier(best).name : '-'}, best chain x${p.topChain.toFixed(2)}, best boost ${tier(p.topLevel).name}`)
    r.free()
  }
  console.log(out.join('\n'))
}, 60000)
