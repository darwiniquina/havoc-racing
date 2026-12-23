import { CatmullRomCurve3, Vector3 } from 'three'
import { clamp, delta, mix, wrap } from './data'
import { tracks } from './themes'

export const halfRoad = 12
export interface Section {
  x: number
  z: number
  y: number
  h: number
  turn: number
}
export interface Ramp {
  s: number
  lane: number
  width: number
  run: number
  rise: number
  launch: number
}
export interface Cut {
  s: number
  side: number
  reach: number
}
export interface Point {
  s: number
  lane: number
}
export class Track {
  readonly theme
  readonly length: number
  readonly steps: number
  readonly spacing: number
  readonly path: Section[]
  readonly ramps: Ramp[] = []
  passage = { start: 0, end: 0 }
  gap?: { start: number; end: number; left: number; right: number }
  readonly cuts: Cut[] = []
  readonly tokens: Point[] = []
  readonly boxes: Point[] = []
  readonly hazards: Point[] = []
  readonly gates: Point[] = []
  constructor(
    readonly index: number,
    readonly reverse = false,
  ) {
    this.theme = { ...tracks[index] }
    const pts = this.theme.points.map(([x, z]) => new Vector3(x, 0, z))
    const curve = new CatmullRomCurve3(reverse ? [pts[0], ...pts.slice(1).reverse()] : pts, true)
    curve.arcLengthDivisions = 3200
    this.length = curve.getLength()
    this.steps = Math.ceil(this.length / 2)
    this.spacing = this.length / this.steps
    this.path = Array.from({ length: this.steps }, (_, i) => {
      const t = i / this.steps,
        p = curve.getPointAt(t),
        d = curve.getTangentAt(t)
      const angle = t * Math.PI * 2 * (reverse ? -1 : 1)
      const height = [11, 3, 6, 24, 7, 10][index]
      const y = height * (0.7 * Math.sin(2 * angle) + 0.36 * Math.sin(5 * angle) + 0.14 * Math.cos(8 * angle))
      return { x: p.x, z: p.z, y, h: Math.atan2(d.x, -d.z), turn: 0 }
    })
    for (let i = 0; i < this.steps; i++) {
      const p = this.path
      p[i].turn = delta(p[(i + 4) % this.steps].h - p[wrap(i - 4, this.steps)].h) / (8 * this.spacing)
    }
    this.features()
  }
  at(s: number): Section {
    const t = wrap(s, this.length) / this.spacing,
      i = Math.floor(t) % this.steps
    const a = this.path[i],
      b = this.path[(i + 1) % this.steps],
      f = t - Math.floor(t)
    return {
      x: mix(a.x, b.x, f),
      z: mix(a.z, b.z, f),
      y: mix(a.y, b.y, f),
      h: a.h + delta(b.h - a.h) * f,
      turn: mix(a.turn, b.turn, f),
    }
  }
  pos(s: number, lane = 0, dy = 0) {
    const p = this.at(s)
    return new Vector3(p.x + Math.cos(p.h) * lane, p.y + dy, p.z + Math.sin(p.h) * lane)
  }
  project(x: number, z: number, near: number): Point {
    let s = near
    for (let i = 0; i < 2; i++) {
      const p = this.at(s),
        dx = x - p.x,
        dz = z - p.z
      const d = dx * Math.cos(p.h) + dz * Math.sin(p.h)
      s += clamp((dx * Math.sin(p.h) - dz * Math.cos(p.h)) / Math.max(0.35, 1 - p.turn * d), -4, 4)
    }
    const p = this.at(s)
    return { s, lane: (x - p.x) * Math.cos(p.h) + (z - p.z) * Math.sin(p.h) }
  }
  branch(s: number) {
    for (const c of this.cuts) {
      const f = (s - c.s) / 105
      if (Math.abs(f) < 1) return c.side * c.reach * Math.cos((f * Math.PI) / 2) ** 2
    }
    return 0
  }
  bounds(s: number) {
    const d = this.branch(s)
    return [Math.min(-16, d - 6), Math.max(16, d + 6)]
  }
  rampAt(s: number, lane: number) {
    return this.ramps.find((r) => s >= r.s - r.run && s < r.s && Math.abs(lane - r.lane) < r.width / 2)
  }
  missing(s: number, lane: number) {
    const g = this.gap
    return !!g && s >= g.start && s < g.end && lane > g.left && lane < g.right
  }
  floor(s: number, lane: number) {
    const t = wrap(s, this.length),
      r = this.rampAt(t, lane)
    return this.at(t).y + (r ? r.rise * (1 + (t - r.s) / r.run) : 0)
  }
  private features() {
    const n = this.length
    const clear = (s: number, list: { s: number }[], gap: number) =>
      list.every((p) => Math.abs(s - p.s) > gap)
    const candidates: { s: number; bend: number; straight: number }[] = []
    for (let s = 150; s < n - 165; s += 10) {
      const bend = Math.abs(delta(this.at(s + 75).h - this.at(s - 75).h))
      const straight =
        Math.abs(delta(this.at(s + 95).h - this.at(s - 25).h)) +
        Math.abs(delta(this.at(s + 45).h - this.at(s).h))
      candidates.push({ s, bend, straight })
    }
    for (const c of candidates.sort((a, b) => b.bend - a.bend)) {
      if (this.cuts.length === 2) break
      if (c.s < 320 || !clear(c.s, this.cuts, 480)) continue
      let peak = 0
      for (let j = -80; j < 81; j += 4) peak = Math.max(peak, Math.abs(this.at(c.s + j).turn))
      if (peak > 0.026) continue
      this.cuts.push({ s: c.s, side: Math.sign(this.at(c.s).turn), reach: clamp(0.66 / peak, 20, 30) })
    }
    const slots = [165, 0.25 * n, 0.47 * n, 0.66 * n, 0.84 * n]
    slots.forEach((s, i) => {
      const choice = candidates
        .filter(
          (c) => Math.abs(c.s - s) < n * 0.13 && clear(c.s, this.ramps, 235) && clear(c.s, this.cuts, 140),
        )
        .sort((a, b) => (a.straight - b.straight) * 195 + Math.abs(a.s - s) - Math.abs(b.s - s))[0]
      if (!choice) return
      const big = i === 0 || i === 2 || i === 4
      this.ramps.push({
        s: choice.s,
        lane: [0, 5, -4, -5, 3][i],
        width: i === 0 ? 17 : 11,
        run: big ? 22 : 15,
        rise: big ? 4.2 : 2.3,
        launch: big ? 19 : 12.5,
      })
    })
    if (this.index === 0 || this.index === 5) {
      const jump = this.ramps.find((r) => r.rise > 4 && r.s > 400 && Math.abs(r.lane) > 2)
      if (jump)
        this.gap = { start: jump.s, end: jump.s + 36, left: jump.lane - 4.35, right: jump.lane + 4.35 }
    }
    let best = -Infinity
    for (let start = 130; start < n - 260; start += 8) {
      const end = start + 144
      const gap = Math.min(
        ...this.ramps.map((r) => (r.s > start ? r.s - end - 40 : start - r.s - 254)),
        ...this.cuts.map((c) => Math.abs(c.s - start - 72) - 178),
      )
      const score = Math.min(0, gap) * 9 - Math.abs(delta(this.at(start).h - this.at(end).h)) * 30
      if (score > best) {
        best = score
        this.passage = { start, end }
      }
    }
    for (let s = 75; s < n - 80; s += 185) {
      if (!clear(s, this.ramps, 52)) continue
      for (const lane of [-7, 0, 7]) this.boxes.push({ s, lane })
    }
    for (const c of this.cuts) {
      this.tokens.push({ s: c.s, lane: this.branch(c.s) })
      this.gates.push({ s: c.s - 48, lane: this.branch(c.s - 48) })
    }
    this.tokens.push({ s: Math.round(n * 0.8), lane: -10 })
    for (let s = 320; s < n - 100; s += 365) {
      if (clear(s, this.ramps, 112) && clear(s, this.boxes, 28) && Math.abs(this.branch(s)) < 2)
        this.hazards.push({ s, lane: this.hazards.length % 2 === 0 ? -8.5 : 8.5 })
    }
  }
}
