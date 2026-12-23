import * as T from 'three'
import { type Shapes, sign } from './world'
import { banner } from './art'
import type { Track } from './track'
import { random, TAU } from './data'

export function scenery(t: Track, b: Shapes, root: T.Group) {
  const rand = random(175 + t.index),
    th = t.theme
  const board = banner(th.name, th.terrain, th.accent)
  const trackside = (i: number, s: number) => Math.abs(t.bounds(i)[s > 0 ? 1 : 0])
  // Exclude large landmarks facing a nearby stretch of the course.
  function clear(p: T.Vector3, margin: number) {
    for (let i = 0; i < t.steps; i += 6) {
      const pt = t.path[i]
      if (Math.abs(pt.x - p.x) < margin && Math.hypot(pt.x - p.x, pt.z - p.z) < margin) return false
    }
    return true
  }
  const big = t.ramps.find((r) => r.s > 380 && r.rise > 4) ?? t.ramps[0]
  const s = big.s,
    h = -t.at(s).h
  const side = t.at(s + 60).turn > 0 ? -1 : 1
  if (t.index === 1) {
    // Container ship and bridge alongside the long harbor jump.
    const mid = t.at(s + 52)
    const yaw = -mid.h
    const at = (z: number, x: number, y: number) =>
      t.pos(s + 52, side * x, y).add(new T.Vector3(-Math.sin(yaw) * (z - 52), 0, -Math.cos(yaw) * (z - 52)))
    b.box(at(52, 39, 2), 24, 14, 111, 0x21394c, yaw)
    b.box(at(52, 39, 8.5), 24.4, 1.1, 112, 0xe04d26, yaw)
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 2; j++) {
        b.box(at(i * 13, 34, 10 + j * 3.5), 7, 3.38, 12.7, [0x2b90af, 0xd04829, 0xf3b636][(i + j) % 3], yaw)
      }
    b.box(at(83, 41, 14), 19, 16, 19, 0xdde0cf, yaw)
    b.box(at(83, 41, 20), 20, 2.6, 20, 0x274964, yaw)
    b.box(at(83, 41, 24), 13, 4, 12, 0xf2f5e1, yaw)
    b.add('tube', at(83, 41, 29), 0.55, 12, 0.55, 0x25202a, h)
    for (let j = 0; j < 10; j++) b.add('light', at(j * 8, 26.94, 5), 0.2, 1.12, 3.2, 0xffedac, yaw)
  }
  if (t.index === 2) {
    for (const dir of [-1, 1])
      for (let i = -2; i < 11; i++) {
        const z = s + i * 12,
          lane = dir * 24
        b.box(t.pos(z, lane, -14), 19, 28, 14, 0x25233c, -t.at(z).h)
        b.add(
          'light',
          t.pos(z, dir * 16.6, 0.18),
          0.65,
          0.26,
          12.3,
          dir > 0 ? 0x33f7ff : 0xfe28a2,
          -t.at(z).h,
        )
        b.box(t.pos(z, lane, 1), 5.5, 3, 7, 0x393753, -t.at(z).h)
        b.add('tube', t.pos(z, lane, 2.7), 4.6, 0.5, 4.6, 0x131b26)
      }
  }
  if (t.index === 3) {
    const fall = t.passage.start + 88
    for (let i = -2; i <= 2; i++)
      b.add('rock', t.pos(fall + i * 14, side * 54, 12), 37, 53 - i * i * 4, 41, 0x617574, h)
    for (let j = -5; j <= 5; j++) {
      const pos = t.pos(fall + j * 1.86, side * (33 + rand() * 2), 17)
      b.box(pos, 2, 36 + rand() * 5, 2.4, j % 2 ? 0x81d4ef : 0xc7f8f8, -t.at(fall).h)
      b.add('bush', t.pos(fall + j * 2, side * 29, 1), 8, 5, 6, 0xdffaf6)
    }
    b.box(t.pos(fall, side * 28, -1.35), 22, 2, 54, 0x238aa7, -t.at(fall).h)
  }
  if (t.index === 4) {
    for (const dir of [-1, 1])
      for (let j = -1; j < 6; j++) {
        const z = s + 20 * j,
          yaw = -t.at(z).h
        b.add('light', t.pos(z, dir * 23, 0.23), 13, 0.35, 22, 0xff6514, yaw)
        b.add('tube', t.pos(z, dir * 26, 6), 4, 15, 4, 0x382829, yaw)
        for (let i = 0; i < 4; i++) b.add('tube', t.pos(z, dir * 26, 2 + i * 3), 4.33, 0.91, 4.33, 0xf0681c)
      }
  }
  for (let i = 0; i < t.length; i += 12) {
    const h = -t.at(i).h
    for (const s of [-1, 1]) {
      if (i >= t.passage.start - 6 && i <= t.passage.end + 6) continue
      if (t.index === 1 && s === side && i > big.s - 30 && i < big.s + 114) continue
      if ((t.index === 2 || t.index === 4) && i > big.s - 36 && i < big.s + 138) continue
      const edge = trackside(i, s)
      const pos = (lane: number, y = 0) => t.pos(i, (edge + lane) * s, y)
      if (i % 264 === 72) {
        root.add(sign(board, 17, 3.1, pos(5, 5), h - s * 1.16))
        b.box(pos(5, 2), 0.5, 5, 0.5, 0x343442, h)
      }
      if (i % 84 === 0) {
        b.box(pos(2, 4), 0.19, 8, 0.19, 0x282a37, h)
        b.box(pos(2, 7.5), 3.5, 0.2, 0.23, 0x202332, h)
        if (t.index === 0 || t.index === 3 || t.index === 5) {
          b.box(pos(2, 6.7), 0.16, 1.55, 3.4, i % 168 ? 0xf55722 : 0xd4f22b, h)
          b.box(pos(2, 6.65), 0.18, 1.56, 0.62, 0x222c3b, h)
        } else b.add('light', pos(1, 7.35), 1.47, 0.28, 0.34, t.index === 2 ? 0x56ffff : 0xffc648, h)
      }
      if (t.index === 0) {
        if (rand() < 0.28) {
          const d = 4 + rand() * 9,
            a = 1 + rand() * 4
          b.add('tube', pos(d, a * 0.44), 0.54, a, 0.54, 0x436149, h)
          for (const j of [-1, 1]) {
            const v = a * (j < 0 ? 0.4 : 0.59)
            b.box(pos(d + j * 0.42, v), 0.85, 0.33, 0.32, 0x4f7051, h)
            b.add('tube', pos(d + j * 0.77, v + 0.54), 0.33, 1.4, 0.34, 0x4c7154, h)
          }
        }
        if (rand() < 0.77) {
          const d = 7 + rand() * 13,
            r = 2 + rand() * 7
          b.add('boulder', pos(d, r * 0.11), r, r * 0.7, r * 1.1, rand() < 0.5 ? 0xc67549 : 0xab5436, rand() * 4)
        }
        if (i % 36 === 0) {
          const w = 17 + rand() * 37,
            height = 9 + rand() ** 2 * 76,
            d = 19 + w * 0.6 + rand() * 40
          if (clear(pos(d), w * 0.61 + 18)) mesa(b, pos(d), w, height, h + rand())
        }
      } else if (t.index === 1) {
        if (i % 24 === 0) {
          const colors = [0xd24721, 0x236b82, 0xf49a22, 0xa9c2bc, 0x193d5d]
          const count = 1 + Math.floor(rand() * 4)
          for (let j = 0; j < count; j++) {
            const col = colors[Math.floor(rand() * colors.length)]
            b.box(pos(8, j * 3.89 + 1.73), 4.4, 3.84, 16, col, h)
            for (const k of [-1, 1]) b.box(pos(5.77, j * 3.89 + 1.73 + k * 1.78), 0.16, 0.16, 16, 0x243b4b, h)
          }
        }
        if (i % 144 === 0) {
          b.box(pos(18, 15), 2.3, 31, 2.3, 0xf58622, h)
          b.box(pos(18, 31), 35, 2, 2, 0xf6ac25, h, 0, s * 0.15)
          b.box(pos(19, 34), 4, 5, 4, 0x303954, h)
          b.box(pos(4, 23), 0.18, 12, 0.18, 0x141e28, h)
          b.box(pos(4, 16), 0.85, 2, 0.9, 0x25323a, h)
        }
        if (i % 108 === 0) b.box(pos(55, 6), 34, 18, 69, 0x53707c, h)
      } else if (t.index === 2) {
        if (i % 24 !== 0) continue
        const height = 13 + rand() * 82,
          d = 18 + rand() * 12
        const color = [0x27e1ff, 0xff498e, 0xffc269, 0x775afb][Math.floor(rand() * 4)]
        b.box(pos(d, height * 0.5 - 2), 22, height + 6, 22, rand() > 0.5 ? 0x302351 : 0x191931, h)
        b.add('light', pos(d - 11.05, height * 0.5), 0.28, height, 1.2, color, h)
        for (let j = 4; j < height; j += 4.6) {
          if (rand() > 0.26) b.add('light', pos(d - 11.12, j), 0.22, 0.53, 18, color, h)
        }
        b.box(pos(d, height + 3), 16, 5, 17, 0x211830, h)
        b.add('light', pos(d, height + 6), 16, 0.43, 17, color, h)
        if (i % 120 === 0) {
          b.box(pos(1.6, 5), 0.5, 10, 0.5, 0x233344, h)
          b.add('light', pos(1.6, 9.95), 6, 0.36, 1, 0xff38de, h)
        }
      } else if (t.index === 3) {
        for (let j = 0; j < 4; j++) {
          const a = 3 + rand() * 37,
            hh = 7 + rand() * 18,
            k = rand() * 6
          const base = pos(a, -2)
          base.z += Math.cos(h) * k
          base.x += Math.sin(h) * k
          pine(b, base, hh)
        }
        if (i % 48 === 0) b.add('boulder', pos(21, 1), 14 + rand() * 17, 10 + rand() * 10, 29, th.rock, rand())
      } else if (t.index === 4) {
        if (i % 36 === 0) {
          const y = 14 + rand() * 39
          b.add('tube', pos(11, y / 2 - 2), 8, y + 5, 8, 0x694750, h)
          for (let j = 0; j < 4; j++)
            b.add('tube', pos(11, y - j * 3), 8.31, 1, 8.31, j % 2 ? 0xb82c13 : 0xd7a894, h)
          b.add('light', pos(11, y + 1), 6.8, 0.8, 6.8, 0xff8b1b)
          b.box(pos(35, 8), 37, 23, 34, 0x473940, h)
          for (let j = 0; j < 4; j++) b.add('light', pos(16.4, 3 + j * 4), 0.2, 1.3, 25, 0xff5409, h)
        }
        if (i % 192 === 0 && t.ramps.every((r) => i - r.s < 0 || i - r.s > 235)) {
          b.box(pos(2, 11), 1, 22, 1, 0x372431, h)
          b.box(pos(2, 21), edge * 2 + 4, 1.67, 2.6, 0x503f49, h)
          b.add('light', pos(2, 20.1), edge * 2 + 4, 0.25, 2.6, 0xff841a, h)
        }
      } else {
        if (s === 1) {
          if (i % 24 === 0) b.add('rock', pos(25, 3), 30, 12 + rand() * 26, 28, th.rock, h)
          if (i % 48 === 0) b.box(pos(14, 4), 10, 10, 12, 0xf4e1ba, h)
        } else b.box(pos(68, -2.7), 100, 1.8, 26, 0x07b2c7, h)
        if (rand() < 0.54) {
          const hh = 6 + rand() * 8,
            d = s === 1 ? 5 : 3 + rand() * 12
          b.add('tube', pos(d, hh / 2 - 0.5), 0.52, hh + 1, 0.52, 0x855035, h)
          for (let j = 0; j < 7; j++) {
            const a = (TAU * j) / 7
            const tip = pos(d, hh)
            tip.x += Math.cos(a) * 2.2
            tip.z -= Math.sin(a) * 2.2
            b.add('bush', tip, 6, 0.65, 1.8, j % 2 ? 0x397b39 : 0x6ea637, a, 0, -0.19)
          }
        }
      }
    }
  }
}
export function mesa(b: Shapes, p: T.Vector3, w: number, h: number, yaw: number) {
  const center=p.clone()
  center.y+=h*.5-4
  b.add('mesa',center,w,h+9,w*.86,0xc08465,yaw)
}
function pine(b: Shapes, p: T.Vector3, h: number) {
  b.box(p.clone().add(new T.Vector3(0, h * 0.26, 0)), 0.74, h * 0.61, 0.74, 0x50392c)
  for (let j = 0; j < 3; j++) {
    const k = h * (0.47 - 0.086 * j)
    b.add(
      'cone',
      p.clone().add(new T.Vector3(0, h * (0.43 + 0.225 * j), 0)),
      k,
      k * 1.42,
      k,
      [0x224b3a, 0x326649, 0x518550][j],
    )
  }
}
