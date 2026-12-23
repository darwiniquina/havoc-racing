import { it, expect } from 'vitest'
import RAPIER from '@dimforge/rapier3d-compat'
import { Race } from '../src/race'
import { driveAI } from '../src/rivals'
import { neutral, wrap, delta } from '../src/data'
it('runs every route as a full eight-car race', async () => {
  await RAPIER.init()
  const results = []
  for (let i = 0; i < 12; i++) {
    const r = new Race(
      {
        track: i % 6,
        reverse: i >= 6,
        car: i,
        difficulty: i % 4,
        weapons: true,
        catchup: true,
        color: 0,
        mode: 'Quick Race',
      },
      938 + i,
    )
    let u = neutral(),
      wall = 0,
      spin = 0,
      air = 0,
      shortcuts = 0,
      inside = false
    for (let j = 0; j < 120 * 360 && !r.end; j++) {
      if (j % 4 === 0) u = driveAI(r, r.player)
      const old = r.player.hit,
        oldSpin = r.player.spin,
        was = r.player.air
      r.step(u)
      const s = wrap(r.player.s, r.track.length)
      if (r.player.hit && !old) wall++
      if (r.player.spin && !oldSpin) spin++
      if (r.player.air && !was) air++
      const cut = r.track.branch(s)
      if (!inside && Math.abs(cut) > 16 && Math.abs(cut - r.player.lane) < 6) {
        inside = true
        shortcuts++
      }
      if (!cut) inside = false
      u.fire = -1
    }
    const vals = r.racers.map((c) => c.s / r.track.length)
    results.push([
      i,
      r.rank,
      r.clock.toFixed(1),
      Math.min(...vals).toFixed(1),
      wall,
      spin,
      air,
      r.player.tricks,
      r.player.slides,
      shortcuts,
      r.track.ramps.length,
    ])
    expect.soft(r.player.done).toBe(true)
    expect.soft(Math.min(...vals)).toBeGreaterThan(1.6)
    r.free()
  }
  console.log(
    'i rank time lastLap hits spins jumps tricks slides cuts ramps\n' +
      results.map((l) => l.join(' ')).join('\n'),
  )
}, 240000)
it('takes first ramp with gas only and lands a backflip', () => {
  const r = new Race({
    track: 0,
    reverse: false,
    car: 0,
    difficulty: 1,
    weapons: false,
    catchup: true,
    color: 0,
    mode: 'Free Ride',
  })
  let frames = 0
  const c = r.player
  for (let j = 0; j < 120 * 14; j++) {
    const u = { ...neutral(), throttle: 1 }
    if (c.air) {
      frames++
      if (frames < 115) {
        u.pitch = -1
        u.stunt = true
      }
    }
    r.step(u)
    if (j % 120 === 0)
      console.log(
        [j / 120, c.speed, c.s, c.lane, c.y, c.air?.vy, delta(c.heading - r.track.at(c.s).h), c.tricks]
          .map((x) => x?.toFixed(2))
          .join(' '),
      )
  }
  expect(c.tricks).toBeGreaterThan(0)
  r.free()
})
