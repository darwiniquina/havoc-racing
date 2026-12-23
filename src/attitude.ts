import { clamp, delta, TAU } from './data'

export type Vec = [number, number, number]
const length = (v: Vec) => Math.hypot(v[0], v[1], v[2])
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** Points on the car that can touch the ground, measured from its centre: tires, bumpers, roof. */
const hull: Vec[] = [-1, 1].flatMap((x) =>
  [-1, 1].flatMap((z): Vec[] => [[x * 0.85, -0.7, z * 1.45], [x * 0.9, -0.35, z * 2.1], [x * 0.92, 0.12, z * 2], [x * 0.6, 0.6, z * 0.65 + 0.35]]),
)
export const rideHeight = 0.7

/**
 * The car as one solid body: an orientation and a spin about its own axes. x is nose up,
 * y is turning left, z is rolling left. Every change goes through the spin, so the car can
 * speed up, slow down or be nudged level but never jump to a new angle.
 */
export class Attitude {
  q: [number, number, number, number] = [0, 0, 0, 1]
  w: Vec = [0, 0, 0]
  get spin() {
    return length(this.w)
  }
  /** Eases the spin toward a wanted one and turns the body. */
  drive(wanted: Vec, response: number, dt: number) {
    const k = 1 - Math.exp(-dt * response)
    for (const i of [0, 1, 2]) this.w[i] += (wanted[i] - this.w[i]) * k
    this.turn(dt)
  }
  turn(dt: number) {
    const rate = this.spin
    if (rate < 1e-6) return
    const h = (rate * dt) / 2,
      s = Math.sin(h) / rate,
      c = Math.cos(h)
    const [x, y, z, w] = this.q,
      [a, b, d] = [this.w[0] * s, this.w[1] * s, this.w[2] * s]
    const q = [w * a + x * c + y * d - z * b, w * b - x * d + y * c + z * a, w * d + x * b - y * a + z * c, w * c - x * a - y * b - z * d]
    const n = Math.hypot(...q)
    this.q = [q[0] / n, q[1] / n, q[2] / n, q[3] / n]
  }
  /** The rotation still needed to be level and facing forward, the short way round. */
  get shortest(): { axis: Vec; angle: number } {
    const [x, y, z, w] = this.q,
      s = w < 0 ? 1 : -1,
      n = Math.hypot(x, y, z)
    if (n < 1e-6) return { axis: [1, 0, 0], angle: 0 }
    return { axis: [(x * s) / n, (y * s) / n, (z * s) / n], angle: 2 * Math.atan2(n, Math.abs(w)) }
  }
  /** The same, but carrying on in the direction the car is already turning. */
  get onward(): { axis: Vec; angle: number } {
    const r = this.shortest
    if (dot(r.axis, this.w) >= 0) return r
    return { axis: [-r.axis[0], -r.axis[1], -r.axis[2]], angle: TAU - r.angle }
  }
  get tilt() {
    return Math.acos(clamp(1 - 2 * (this.q[0] ** 2 + this.q[2] ** 2), -1, 1))
  }
  get offset() {
    const [x, y, z, w] = this.q
    return Math.abs(delta(Math.atan2(2 * (w * y + x * z), 1 - 2 * (x * x + y * y))))
  }
  /** How far off a clean landing is, in radians. Facing sideways is more forgiving than leaning. */
  get misalignment() {
    return this.tilt > 1.4 ? this.tilt : Math.max(this.tilt, this.offset * 0.63)
  }
  /** Distance from the centre down to the lowest part of the car. */
  get reach() {
    const [x, y, z, w] = this.q
    const row: Vec = [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)]
    return Math.max(...hull.map((p) => -dot(row, p)))
  }
  /** On the ground: suspension and gravity pull the raised wheels down, with a little bounce. */
  settle(mass: number, dt: number) {
    const { axis, angle } = this.shortest,
      k = 9.5 / Math.sqrt(mass)
    for (const i of [0, 1, 2]) this.w[i] += (axis[i] * angle * k * k - 2 * 0.52 * k * this.w[i]) * dt
    this.turn(dt)
    return angle < 0.012 && this.spin < 0.08
  }
  /** After a wipeout: roll on over the ground and come up on the wheels as the time runs out. */
  tumble(left: number, dt: number) {
    const { axis, angle } = this.onward
    const rate = clamp(angle / Math.max(0.14, left - 0.12), 0, 8.5)
    this.drive([axis[0] * rate, axis[1] * rate, axis[2] * rate], 9, dt)
  }
}
