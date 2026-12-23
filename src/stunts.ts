import { clamp, TAU, type Controls } from './data'
import { Attitude, type Vec } from './attitude'

export interface Rotation {
  name: string
  axes: number
  sign: number
}
/** Points a jump needs for each boost level. Past the end, every further level costs the same again. */
const marks = [0, 0.9, 2, 3.2, 4.6, 6.2]
export const levelFor = (points: number) => {
  let level = 0
  while (points >= (marks[level + 1] ?? 6.2 + (level - 4) * 1.9)) level++
  return level
}
function describe(arc: Vec): Rotation {
  const n = Math.hypot(...arc),
    [x, y, z] = arc.map((v) => Math.abs(v) / n)
  const main = x >= y && x >= z ? 0 : z >= y ? 2 : 1
  const used = [x, y, z].map((v) => v > 0.38)
  const axes = used.filter(Boolean).length
  const name =
    axes > 2 ? 'Rodeo'
    : axes === 2 ? (!used[1] ? 'Corkscrew' : used[0] ? 'Twist flip' : 'Spiral roll')
    : main === 0 ? (arc[0] > 0 ? 'Backflip' : 'Front flip')
    : main === 2 ? 'Barrel roll' : 'Flat spin'
  return { name, axes, sign: Math.sign(arc[main]) }
}
export class Air {
  // Radians per second at full input. A flip takes a bit over a second, so the car reads as heavy.
  static rate = 5.3
  attitude = new Attitude()
  rotations: Rotation[] = []
  elapsed = 0
  left = Infinity
  gravity = 16
  /** Rotation since the last full turn. Turning back undoes it, so wiggling earns nothing. */
  arc: Vec = [0, 0, 0]
  private mode: 'hold' | 'finish' | 'ease' = 'ease'
  constructor(public vy: number, from?: Attitude) {
    if (from) this.attitude = from
  }
  step(input: Controls, ability: number, dt: number, left = Infinity) {
    this.elapsed += dt
    this.left = left
    this.vy -= this.gravity * dt
    const a = this.attitude,
      rate = Air.rate * ability
    const push: Vec = input.stunt ? [-input.pitch, -input.yaw, -input.roll] : [0, 0, 0]
    const size = Math.hypot(...push)
    if (size > 0.1) {
      this.mode = 'hold'
      const speed = (rate * Math.min(1, size) * (size > 1.2 ? 1.12 : 1)) / size
      a.drive([push[0] * speed, push[1] * speed, push[2] * speed], 5.5, dt)
    } else {
      const { axis, angle } = a.onward
      if (this.mode === 'hold') {
        // Let go: carry a flip that is well under way round to level, otherwise let it die down.
        const turned = TAU - angle + a.spin * 0.15
        const possible = angle / rate + 0.35 < left || angle < Math.PI
        this.mode = a.spin > 0.5 && turned > 1.4 && possible ? 'finish' : 'ease'
      }
      if (this.mode === 'finish' && (angle < 0.45 || angle > TAU - 0.5)) this.mode = 'ease'
      if (this.mode === 'finish') {
        const pace = clamp(angle / Math.max(0.25, Math.min(left, 1.7) - 0.3), 2.4, rate * 1.05)
        const speed = Math.min(pace, 1.2 + angle * 3.4)
        a.drive([axis[0] * speed, axis[1] * speed, axis[2] * speed], 6, dt)
      } else {
        const r = a.shortest,
          // Unhurried with height to spare, up to normal flip speed when the ground is close.
          speed = Math.min(clamp(r.angle / Math.max(0.2, left - 0.3), 1.9, 3.6), r.angle * 4)
        a.drive([r.axis[0] * speed, r.axis[1] * speed, r.axis[2] * speed], 6.5, dt)
      }
    }
    for (const i of [0, 1, 2]) this.arc[i] += a.w[i] * dt
    const n = Math.hypot(...this.arc)
    if (n > TAU * 0.93) {
      this.rotations.push(describe(this.arc))
      for (const i of [0, 1, 2]) this.arc[i] -= (this.arc[i] / n) * TAU
    }
  }
  get count() {
    return this.rotations.length
  }
  get name() {
    if (!this.count) return 'Airborne'
    const groups = new Map<string, number>()
    for (const r of this.rotations) groups.set(r.name, (groups.get(r.name) ?? 0) + 1)
    const names = [...groups].map(([name, n]) => (n === 1 ? '' : n === 2 ? 'Double ' : n === 3 ? 'Triple ' : n + '× ') + name)
    return names.length > 3 ? names.length + '-way freestyle' : names.join(' + ')
  }
  /** Worth of the jump so far: each rotation adds more than the last, mixed axes and new moves add most. */
  get complexity() {
    let points = 0
    const seen = new Set<string>()
    this.rotations.forEach((r, i) => {
      points += (1 + 0.18 * i) * [1, 1.35, 1.6][r.axes - 1]
      if (i && !seen.has(r.name + r.sign)) points += 0.6
      seen.add(r.name + r.sign)
    })
    return points
  }
  get misalignment() {
    return this.attitude.misalignment
  }
  /** `fresh` is 1 for a new trick and falls each time the same one is repeated. */
  land(fresh = 1) {
    const error = this.misalignment
    const quality = error < 0.2 ? 'Perfect' : error < 0.6 ? 'Clean' : error < 1.22 ? 'Rough' : 'Crash'
    const points = this.complexity * fresh * { Perfect: 1.25, Clean: 1, Rough: 0.5, Crash: 0 }[quality]
    return { quality, points, score: Math.round(1000 * points) }
  }
}

export interface Tier {
  name: string
  color: string
  charge: number
  duration: number
  power: number
}
const turbo: Tier[] = [
  { name: 'Charging', color: '#ffffff', charge: 0, duration: 0, power: 0 },
  { name: 'Blue', color: '#38daff', charge: 0.31, duration: 0.85, power: 0.74 },
  { name: 'Orange', color: '#ff952f', charge: 0.91, duration: 1.5, power: 1 },
  { name: 'Purple', color: '#d780ff', charge: 1.68, duration: 2.4, power: 1.22 },
  { name: 'Gold', color: '#ffd93b', charge: 2.7, duration: 3.3, power: 1.44 },
  { name: 'Fire', color: '#ff5a24', charge: 3.9, duration: 4.3, power: 1.68 },
]
export const gold = 4
export const fire = 5
const beyond: Tier[] = []
/** Boost levels never run out. Past Fire each one lasts longer and adds a slightly smaller step of speed. */
export function tier(stage: number): Tier {
  if (stage <= fire) return turbo[stage]
  const n = stage - fire
  return (beyond[n] ??= {
    name: 'Fire ×' + (n + 1),
    color: turbo[fire].color,
    charge: 3.9 + n * 1.3,
    duration: 4.3 + n * 0.9,
    power: 1.68 + 0.5 * Math.log1p(n * 0.35),
  })
}
/** The colours with their own tire sparks; everything past Fire shares its flames. */
export const sparkColors = turbo.slice(1).map((t) => t.color)

// Charge is earned only while the rear tires slide through a turn.
export class Slide {
  direction = 0
  time = 0
  charge = 0
  stage = 0
  bad = false
  private blocked = false
  private straight = 0
  /** Ends the slide and hands over the level it reached. */
  take(paid = true) {
    const reward = paid ? this.stage : 0
    this.direction = this.stage = this.charge = 0
    return reward
  }
  step(u: Controls, speed: number, canSlide: boolean, slip: number, yawRate: number, dt: number) {
    if (!u.drift) this.blocked = false
    if (!this.direction && !this.blocked && canSlide && u.drift && speed > 10 && Math.abs(u.steer) > 0.15) {
      this.direction = Math.sign(u.steer)
      this.charge = this.stage = this.time = this.straight = 0
      this.bad = false
    }
    if (!this.direction) return 0
    const gripping = slip * this.direction > 0.105 && Math.abs(yawRate) > 0.105
    if (u.drift && gripping && u.throttle > 0.1) {
      this.straight = 0
      this.charge += dt * (0.75 + Math.min(0.4, Math.abs(slip) * 0.65))
      while (this.charge >= tier(this.stage + 1).charge) this.stage++
    } else this.straight += dt
    this.time += dt
    const invalid = this.bad || !canSlide || speed < 8
    // A high charge survives a longer straight between two corners, then fires by itself.
    if (invalid || !u.drift || this.straight > 0.62 + Math.min(4, this.stage) * 0.2) {
      this.blocked = u.drift
      return this.take(!invalid)
    }
    return 0
  }
}
