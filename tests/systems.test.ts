import { beforeAll, expect, it, vi } from 'vitest'
import RAPIER from '@dimforge/rapier3d-compat'
import { Race } from '../src/race'
import { neutral, points, type Setup } from '../src/data'
import { newCup, settle } from '../src/progress'
import { fresh, restore } from '../src/save'

const setup: Setup = {
  mode: 'Showdown',
  track: 0,
  reverse: false,
  difficulty: 1,
  car: 0,
  color: 0,
  weapons: true,
  catchup: false,
}
beforeAll(async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  await RAPIER.init()
})
function place(r: Race, index: number, s: number, lane: number) {
  const c = r.racers[index]
  const p = r.track.pos(s, lane)
  Object.assign(c, { x: p.x, y: p.y, z: p.z, s, lane, heading: r.track.at(s).h })
}
it('fires each item, applies damage, respects a shield and expires transient effects', () => {
  for (let i = 0; i < 10; i++) {
    const r = new Race(setup)
    r.boxes = []
    const p = r.player,
      v = r.racers[1]
    place(r, 0, 10, 0)
    place(r, 1, [3, 8].includes(i) ? 5 : i === 9 ? 14.8 : 20, 0)
    v.speed = 1
    p.inventory = [i, 0]
    r.step({ ...neutral(), fire: 0 })
    expect(p.inventory).toEqual([-1, 0])
    for (let k = 0; k < 34; k++) r.step(neutral())
    if (i === 0) expect(p.boost).toBeGreaterThan(2)
    else if (i === 6) expect(p.shield).toBeGreaterThan(5)
    else if (i === 9) {
      expect(p.ram).toBeGreaterThan(4)
      expect(v.immunity).toBeGreaterThan(0)
    } else expect(v.immunity, 'item ' + i).toBeGreaterThan(0)
    for (let k = 0; k < 1800; k++) r.step(neutral())
    expect(r.effects).toHaveLength(0)
    r.free()
  }
  const r = new Race(setup)
  r.racers[1].shield = 5
  r.player.inventory[1] = 4
  r.step({ ...neutral(), fire: 1 })
  for (let i = 0; i < 60; i++) r.step(neutral())
  expect(r.racers[1].emp).toBe(0)
  r.free()
})
it('banks a keyboard backflip and a sustained drift on the first bend', () => {
  const r = new Race({ ...setup, mode: 'Free Ride', weapons: false })
  const c = r.player
  let air = 0,
    held = 0,
    hits = 0
  for (let i = 0; i < 120 * 16 && !c.slides; i++) {
    const u = { ...neutral(), throttle: 1 }
    if (c.air && air++ < 112) {
      u.stunt = true
      u.pitch = -1
    }
    if (c.s > 358 && held++ < 228) {
      u.drift = true
      u.steer = 1
    }
    r.step(u)
    if (c.hit) hits++
  }
  expect([c.tricks, c.slides, hits]).toEqual([1, 1, 0])
  expect(c.score).toBeGreaterThan(1250)
  expect(c.chassis.boostStage).toBe(3)
  const exitSpeed=c.speed
  for(let i=0;i<45;i++)r.step({...neutral(),throttle:1})
  expect(c.speed).toBeGreaterThan(exitSpeed+5)
  r.free()
})
it('ends a timed session, stores records, and does not end free driving on a lap', () => {
  const s = fresh()
  for (const mode of ['Time Trial', 'Stunt Challenge', 'Free Ride'] as const) {
    const r = new Race({ ...setup, mode })
    r.clock = 119.997
    r.player.score = 1200
    r.player.lap = 3
    place(r, 0, r.track.length * 3 - 0.08, 0)
    r.player.speed = 52
    r.step(neutral())
    expect(r.end).toBe(mode !== 'Free Ride')
    const result = settle(r, s)
    if (mode !== 'Free Ride') expect(result.record).toBe(true)
    r.free()
  }
  expect(Object.keys(s.best)).toHaveLength(2)
})
it('restores a six-round cup, ranks the field, unlocks credits, and awards the cup once', () => {
  let s = fresh()
  s.setup.mode = 'Championship'
  s.cup = newCup(s)
  for (let i = 0; i < 6; i++) {
    const r = new Race({ ...s.setup, track: i })
    r.order = [...r.racers]
    const result = settle(r, s)
    expect(result.standings[0].total).toBe(points[0] * (i + 1))
    expect(result.cupWon).toBe(i === 5)
    s = restore(structuredClone(s))
    r.free()
  }
  expect(s.credits).toBe(5000)
  expect(s.cup).toBeNull()
  expect(s.wins).toBe(6)
})
it('rejects invalid loadout, unsafe key names and partial championship data', () => {
  const s = fresh()
  s.keys[0] = '<script>'
  s.setup.car = 10
  s.setup.track = 24
  s.credits = -34
  s.cup = { ...newCup(s), points: [0] }
  expect(restore(s)).toEqual(fresh())
})

it('clears each broken span at speed and keeps a bypass and a safe low-speed recovery', () => {
  for (const track of [0, 5])
    for (const reverse of [false, true]) {
      for (const type of ['clear', 'bypass', 'slow']) {
        const r = new Race({ ...setup, mode: 'Free Ride', track, reverse, weapons: false })
        const g = r.track.gap!
        expect(g).toBeDefined()
        const middle = (g.left + g.right) / 2
        const lane = type === 'bypass' ? -Math.sign(middle) * 6 : middle
        place(r, 0, g.start - 0.1, lane)
        r.player.speed = type === 'slow' ? 5 : 60
        for (let i = 0; i < 4; i++) r.step(neutral())
        if (type === 'slow') {
          expect(r.player.stun).toBeGreaterThan(0)
          expect(r.track.missing(r.player.s, r.player.lane)).toBe(false)
        } else {
          expect(r.player.high).toBe(type === 'clear')
          for (let i = 0; i < 96; i++) r.step({ ...neutral(), throttle: 1 })
          expect(r.player.s).toBeGreaterThan(g.end)
          expect(r.player.stun).toBe(0)
        }
        r.free()
      }
    }
})
