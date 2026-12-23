import { it } from 'vitest'
import RAPIER from '@dimforge/rapier3d-compat'
import { Race, dt } from '../src/race'
import { neutral, cars } from '../src/data'
import { Air } from '../src/stunts'
it('reports how quick and heavy the driving feels', async () => {
  await RAPIER.init()
  const out: string[] = []
  for (const car of [0, 1, 2, 11]) {
    const make = () => new Race({ mode: 'Free Ride', track: 0, reverse: false, car, color: 0, difficulty: 1, weapons: false, catchup: false })
    const r = make(), c = r.player
    while (c.speed < 100 / 3.6 && r.clock < 15) r.step({ ...neutral(), throttle: 1 })
    const accel = r.clock, mark = c.s
    while (c.speed > 0 && r.clock < 30) r.step({ ...neutral(), brake: 1 })
    const stop = c.s - mark
    r.free()
    const q = make(), p = q.player
    let time = 0, flown = 0, spin = 0
    while (q.clock < 25 && !(spin === 0 && time && !p.air)) {
      q.step({ ...neutral(), throttle: 1, stunt: !!p.air && time < 60, pitch: -1 })
      if (p.air) { time++; flown = p.speed }
      else if (time) break
    }
    const a = new Air(0)
    let flip = 0
    while (Math.abs(a.pitch.angle) < Math.PI * 2 && flip < 600) { a.step({ ...neutral(), stunt: true, pitch: -1 }, cars[car].air, dt); flip++ }
    out.push(`${cars[car].name}: 0-100 ${accel.toFixed(2)}s, stop ${stop.toFixed(1)}m, first jump ${(time * dt).toFixed(2)}s at ${(flown * 3.6).toFixed(0)} km/h, full flip ${(flip * dt).toFixed(2)}s`)
    q.free()
  }
  console.log(out.join('\n'))
})
