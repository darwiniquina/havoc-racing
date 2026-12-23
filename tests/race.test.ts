import { beforeAll, expect, it } from 'vitest'
import RAPIER from '@dimforge/rapier3d-compat'
import { Race, dt } from '../src/race'
import { neutral, type Setup } from '../src/data'
import { Air, Slide, levelFor } from '../src/stunts'
import { Track } from '../src/track'
import { driveAI } from '../src/rivals'
const setup: Setup = {
  mode: 'Quick Race',
  difficulty: 1,
  weapons: true,
  catchup: true,
  car: 0,
  color: 0,
  track: 0,
  reverse: false,
}
beforeAll(async () => {
  await RAPIER.init()
})
it('allows controlled aerial chains, rewards clean landings and penalizes a crash', () => {
  const a = new Air(19)
  for (let i = 0; i < 420; i++)
    a.step({ ...neutral(), stunt: true, pitch: i < 160 ? -1 : 0, roll: i >= 160 && i < 310 ? 1 : 0 }, 1, dt)
  expect(a.count).toBe(2)
  expect(a.name).toBe('Backflip + Barrel roll')
  expect(levelFor(a.land().points)).toBeGreaterThanOrEqual(2)
  a.attitude.q = [1, 0, 0, 0]
  expect(a.land().quality).toBe('Crash')
  expect(a.land().score).toBe(0)
})
it('charges three tiers only while sliding and pays once on release',()=>{
 for (const [seconds,speed,bad,slip,yaw,reward] of [
  [.22,36,0,.44,.4,0],[.62,36,0,.44,.4,1],[1.22,36,0,.44,.4,2],[2,36,0,.44,.4,3],
  [3.2,36,0,.44,.4,4],[4.5,36,0,.44,.4,5],[9.2,36,0,.44,.4,9],
  [2,36,1,.44,.4,0],[2,4,0,.44,.4,0],[2,36,0,0,.4,0],[2,36,0,.41,0,0]
 ]) {
  const d=new Slide()
  const u={...neutral(),steer:1,throttle:1,drift:true}
  for(let i=0;i<seconds/dt;i++)expect(d.step(u,speed,true,slip,yaw,dt)).toBe(0)
  d.bad=!!bad
  u.drift=false
  expect(d.step(u,speed,true,slip,yaw,dt)).toBe(reward)
  expect(d.step(u,speed,true,slip,yaw,dt)).toBe(0)
 }
})
it('keeps track projection continuous through the start line in both directions', () => {
  for (let i = 0; i < 6; i++)
    for (const rev of [false, true]) {
      const t = new Track(i, rev)
      expect(t.ramps.length).toBeGreaterThanOrEqual(3)
      expect(t.cuts).toHaveLength(2)
      expect(t.hazards.length).toBeGreaterThan(0)
      for (let s = -12; s < t.length + 12; s += 10) {
        const p = t.pos(s, 8)
        const q = t.project(p.x, p.z, s - 1)
        expect(q.s).toBeCloseTo(s, 1)
        expect(q.lane).toBeCloseTo(8, 1)
      }
    }
})
it('finishes an eight-car race with working AI and tricks', () => {
  const r = new Race(setup)
  let u = neutral()
  for (let i = 0; i < 120 * 235 && !r.end; i++) {
    if (!(i % 4)) u = driveAI(r, r.player)
    r.step(u)
    u.fire = -1
  }
  console.table(
    r.order.map((c) => ({
      name: c.name,
      progress: Math.round(c.s),
      tricks: c.tricks,
      slides: c.slides,
      time: c.finish,
    })),
  )
  expect(r.end).toBe(true)
  expect(r.player.lapTimes.length).toBe(3)
  expect(r.racers.every((c) => c.s > r.track.length * 2)).toBe(true)
  expect(r.racers.some((c) => c.id && c.tricks > 0)).toBe(true)
  r.free()
}, 30000)
