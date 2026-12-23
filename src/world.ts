import {daylight,dawn,pavement,earth} from './surface'
import * as T from 'three'
import { Track } from './track'
import { asphalt, banner, chevrons, rampTex, roadStamp } from './art'
import { random, TAU } from './data'
import { scenery } from './scenery'

export class Shapes {
  private group = new T.Group()
  private tmp = new T.Object3D()
  private entries = new Map<string, { transforms: T.Matrix4[]; colors: T.Color[] }>()
  add(
    shape: string,
    p: T.Vector3,
    w: number,
    h: number,
    d: number,
    color: number,
    yaw = 0,
    pitch = 0,
    roll = 0,
  ) {
    let batch = this.entries.get(shape)
    if (!batch) {
      batch = { transforms: [], colors: [] }
      this.entries.set(shape, batch)
    }
    this.tmp.position.copy(p)
    this.tmp.scale.set(w, h, d)
    this.tmp.rotation.set(pitch, yaw, roll, 'YXZ')
    this.tmp.updateMatrix()
    batch.transforms.push(this.tmp.matrix.clone())
    batch.colors.push(new T.Color(color))
  }
  box(p: T.Vector3, w: number, h: number, d: number, color: number, yaw = 0, pitch = 0, roll = 0) {
    this.add('box', p, w, h, d, color, yaw, pitch, roll)
  }
  finish() {
    const mat = new T.MeshStandardMaterial({ roughness:.78, envMapIntensity:.45 }),
      light = new T.MeshBasicMaterial()
    for (const [s, batch] of this.entries) {
      const geo =s==='mesa'?escarpment():
        s === 'cone'
          ? new T.ConeGeometry(0.5, 1, 7)
          : s === 'rock'
            ? new T.CylinderGeometry(0.36, 0.55, 1, 8)
            : s === 'tube'
              ? new T.CylinderGeometry(0.5, 0.5, 1, 9)
              : s === 'bush'||s==='boulder'
                ? new T.DodecahedronGeometry(0.56)
                : new T.BoxGeometry()
      const stone=s==='rock'||s==='mesa'||s==='boulder'
      const material=stone?earth(0xfff8df,s==='mesa'?5:2,s==='mesa'?2.8:1.3,T.FrontSide):s==='light'?light:mat
      material.vertexColors=s==='mesa'
      const mesh = new T.InstancedMesh(geo, material, batch.transforms.length)
      mesh.castShadow=mesh.receiveShadow=s!=='light'
      batch.transforms.forEach((m, i) => {
        mesh.setMatrixAt(i, m)
        mesh.setColorAt(i, batch.colors[i])
      })
      this.group.add(mesh)
    }
    return this.group
  }
}
export function lighting(scene:T.Scene,t:Track,garage=false){
  const night=t.index===2
  const evening=garage || night || t.index===4 || t.index===1
  const sky=evening?dawn:daylight
  scene.environment=sky
  scene.environmentIntensity=night?.36:evening?.68:.94
  scene.background=sky
  scene.backgroundIntensity=night?.046:evening?.8:1.27
  scene.environmentRotation.y=scene.backgroundRotation.y=garage?.27:0
  scene.backgroundBlurriness=garage?.016:0
  scene.fog=new T.FogExp2(night?0x30233e:evening?0xc8947d:0xbfc9cf,garage?.007:night?.0037:.00232)
  const sunlight=new T.DirectionalLight(night?0x9181ff:evening?0xffcf9e:0xffebcc,night?.85:garage?2.5:evening?2.07:3.05)
  const hemi=new T.HemisphereLight(night?0xcbd4ff:0xf1f5ff,night?0x8e5ad8:0xaf9584,night?.56:1.05)
  sunlight.position.set(-65,80,-31)
  sunlight.castShadow=true
  const extent=garage?11:56
  Object.assign(sunlight.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent,near:2,far:245})
  sunlight.shadow.camera.updateProjectionMatrix()
  sunlight.shadow.mapSize.set(2048,2048)
  sunlight.shadow.normalBias=garage?.013:.047
  sunlight.shadow.bias=garage?-.000025:-.00014
  sunlight.shadow.radius=2
  scene.add(hemi,sunlight,sunlight.target)
  return sunlight
}

function escarpment(){
  const geo=new T.CylinderGeometry(.38,.52,1,25,14)
  const pos=geo.attributes.position
  const colors=[]
  for(let i=0;i<pos.count;i++){
    let x=pos.getX(i),z=pos.getZ(i),y=pos.getY(i)
    const a=Math.atan2(z,x)
    const chisel=Math.sin(7*a+.8)*.064+Math.cos(5*a+1)*.081+Math.sin(a*13+y*1.6)*.04
    const scale=1+chisel+Math.sin(y*37+Math.sin(3*a))*.032+Math.cos(y*24)*.04
    const h=y+Math.sin(a*4)*.024+Math.sin(a*2+.36)*.033
    pos.setXYZ(i,x*scale,h,z*scale)
    const layer=(.75+.22*Math.sin(y*32+.2)+.14*Math.cos(y*21))*(1+chisel)
    colors.push(layer,layer*.98,layer*.96)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.computeVertexNormals()
  return geo
}
function strip(
  t: Track,
  from: number,
  to: number,
  mat: T.Material,
  edge: (s: number) => number[],
  vertical = false,
  reps = 1,
) {
  const segments = Math.max(1, Math.ceil((to - from) / 3))
  const positions = [],
    uv = [],
    idx = []
  for (let i = 0; i <= segments; i++) {
    const s = from + ((to - from) * i) / segments
    const [l, r, h0, h1] = edge(s)
    positions.push(...t.pos(s, l, h0).toArray(), ...t.pos(s, r, h1).toArray())
    uv.push(0, (i / segments) * reps, 1, (i / segments) * reps)
    const a = i * 2
    if (i) idx.push(a - 2, a - 1, a, a, a - 1, a + 1)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  if (vertical) mat.side = T.DoubleSide
  const surface=new T.Mesh(g, mat)
  surface.receiveShadow=true
  return surface
}
export function sign(map: T.Texture, w: number, h: number, p: T.Vector3, yaw: number) {
  const mesh = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, side: T.DoubleSide,toneMapped:false }))
  mesh.position.copy(p)
  mesh.rotation.y = yaw
  return mesh
}
export function circuit(t: Track) {
  const g = new T.Group(),
    shapes = new Shapes(),
    n = t.length,
    th = t.theme
  const rand = random(133 + t.index)
  const road=pavement(asphalt(th.road,t.index===2),t.index===2?1:t.index===1?.72:.22)
  const ground=earth(th.earth,16,n/8)
  const sand=earth(new T.Color(th.earth).multiplyScalar(.75),6,n/5)
  const concrete =new T.MeshStandardMaterial({color:0x615f63,roughness:.78,side:T.DoubleSide})
  const cut = new T.MeshLambertMaterial({
    color: [0xba7453, 0x64747d, 0x41415c, 0x816446, 0x696270, 0xe9bd7a][t.index],
    side: T.DoubleSide,
  })
  const border = new T.MeshBasicMaterial({ color: t.index === 2 ? 0xff41b8 : 0xffe694, side: T.DoubleSide })
  const coastal = t.index === 5 || t.index === 1
  const bank = (s: number) => {
    const span = Math.max(0, Math.min(1, (s - t.passage.start) / 24, (t.passage.end - s) / 24))
    const w = 65 - span * 48
    return [coastal ? -24 + 7 * span : -w, w, -0.26, -0.26]
  }
  function deck(mat: T.Material, edge: (s: number) => number[], reps = 1) {
    const gap = t.gap
    if (!gap) {
      g.add(strip(t, 0, n, mat, edge, false, reps))
      return
    }
    const { start, end, left, right } = gap
    for (const [from, to] of [
      [0, start],
      [end, n],
    ]) {
      g.add(strip(t, from, to, mat, edge, false, Math.round(((to - from) * reps) / n) || 1))
    }
    for (const side of [-1, 1]) {
      const section = strip(
        t,
        start,
        end,
        mat,
        (s) => {
          const [a, b, c, d] = edge(s)
          return side < 0 ? [a, left, c, d] : [right, b, c, d]
        },
        false,
        1.46,
      )
      if (mat === road) {
        const uv = section.geometry.attributes.uv
        for (let i = 0; i < uv.count; i++)
          uv.setX(i, side < 0 ? (uv.getX(i) * (left + 12)) / 24 : 1 - ((1 - uv.getX(i)) * (12 - right)) / 24)
      }
      g.add(section)
    }
  }
  deck(ground, bank)
  if (coastal) {
    const water = new T.MeshStandardMaterial({ color: t.index === 5 ? 0x086779 : 0x163a4d, side: T.DoubleSide,roughness:.18,metalness:.3 })
    g.add(strip(t, 0, n, water, () => [-118, 30, -4.5, -4.5]))
    for (let i = 0; i < n; i += 4) {
      shapes.add(
        'light',
        t.pos(i, -26 - rand() * 53, -4.39),
        0.37,
        0.054,
        rand() * 8 + 1,
        t.index === 5 ? 0x81eadb : 0x639da8,
        -t.at(i).h,
      )
    }
  }
  deck(sand, () => [-16.6, 16.6, -0.105, -0.105])
  deck(road, () => [-12, 12, 0, 0], Math.round(n / 26))
  if (t.gap) {
    const { start, end, left, right } = t.gap
    const wall = new T.MeshLambertMaterial({ color: t.index === 0 ? 0x87402e : 0x345562, side: T.DoubleSide })
    for (const x of [left, right]) {
      g.add(strip(t, start, end, wall, () => [x, x, -13, 0], true))
      for (let s = start; s < end; s += 2) {
        shapes.box(t.pos(s, x, 0.095), 0.37, 0.19, 2.06, (s - start) % 4 ? 0xffbe12 : 0x151730, -t.at(s).h)
      }
    }
    for (const s of [start, end]) {
      shapes.box(t.pos(s, (left + right) / 2, -6), right - left, 12, 0.27, 0x393241, -t.at(s).h)
      for (let i = 0; i < 5; i++)
        shapes.box(
          t.pos(s, left + 0.7 + 1.75 * i, -1),
          0.27,
          0.34,
          3 + rand() * 3,
          0x50413b,
          -t.at(s).h,
          0.44 * rand(),
        )
    }
    if (t.index === 0) g.add(strip(t, start, end, ground, () => [left, right, -11, -11]))
  }
  for (const c of t.cuts) {
    const from = c.s - 104,
      to = c.s + 104
    g.add(strip(t, from, to, cut, (s) => [t.branch(s) - 5.8, t.branch(s) + 5.8, -0.048, -0.048]))
    for (const d of [-1, 1]) {
      g.add(
        strip(t, from, to, border, (s) => [t.branch(s) + 5.49 * d, t.branch(s) + 5.7 * d, -0.021, -0.021]),
      )
    }
  }
  for (const side of [-1, 1]) {
    const wall = (s: number) => t.bounds(s)[side === 1 ? 1 : 0]
    g.add(strip(t, 0, n, concrete, (s) => [wall(s), wall(s), -0.21, 1.02], true))
    g.add(strip(t, 0, n, border, (s) => [wall(s), wall(s) + side * 0.32, 1.04, 1.04], true))
    g.add(strip(t, 0, n, concrete, (s) => [wall(s) + side * 0.32, wall(s) + side * 0.32, 1.02, -0.32], true))
    for (let i = 0; i < n; i += 6) {
      const p = t.at(i),
        h = -p.h
      if (Math.abs(wall(i)) < 16.2) {
        shapes.box(
          t.pos(i, side * 12.45, -0.02),
          0.8,
          0.13,
          6.1,
          Math.round(i / 6) % 2 ? 0xff4433 : 0xfff6e4,
          h,
        )
        if (i % 24 === 0) {
          shapes.box(t.pos(i, side * 16, 1.28), 0.27, 0.65, 0.29, 0x242c38, h)
          shapes.add(
            'light',
            t.pos(i, side * 16, 1.5),
            0.32,
            0.22,
            0.36,
            t.index === 2 ? 0x42faff : 0xff7027,
            h,
          )
        }
      }
    }
  }
  const arrow = chevrons()
  for (let i = 40; i < n - 55; i += 32) {
    const p = t.at(i)
    if (Math.abs(p.turn) > 0.007) {
      const s = -Math.sign(p.turn),
        d = s * (i >= t.passage.start && i < t.passage.end ? 15.6 : 17)
      const panel = sign(arrow, 7.5, 3.3, t.pos(i, d, 3), -p.h - s * 0.85)
      if (s > 0) panel.scale.x = -1
      g.add(panel)
      shapes.box(t.pos(i, d, 1), 0.3, 2, 0.31, 0x292f3b, -p.h)
    }
  }
  const ramp = new T.MeshStandardMaterial({ map: rampTex(), side: T.DoubleSide,roughness:.68,metalness:.16 })
  const back = new T.MeshLambertMaterial({ color: 0xff5426, side: T.DoubleSide })
  for (const r of t.ramps) {
    const left = r.lane - r.width / 2,
      right = left + r.width
    const y = (s: number) => r.rise * (1 + (s - r.s) / r.run) + 0.061
    g.add(strip(t, r.s - r.run, r.s, ramp, (s) => [left, right, y(s), y(s)]))
    for (const x of [left, right]) {
      g.add(strip(t, r.s - r.run, r.s, back, (s) => [x, x, 0, y(s)], true))
      shapes.box(t.pos(r.s, x, r.rise * 0.5), 0.23, r.rise, 0.28, 0xff7a14, -t.at(r.s).h)
    }
    shapes.box(t.pos(r.s, r.lane, r.rise * 0.5), r.width, r.rise, 0.14, 0x242e44, -t.at(r.s).h)
  }
  const h = -t.at(0).h
  g.add(
    strip(t, -1.5, 1.5, new T.MeshBasicMaterial({ map: roadStamp(), side: T.DoubleSide }), () => [
      -12, 12, 0.04, 0.04,
    ]),
  )
  g.add(sign(banner('Havoc Racing', th.name, '#deff32'), 28, 4.7, t.pos(-0.55, 0, 11.2), h))
  shapes.box(t.pos(0, 0, 10.9), 32, 4.4, 0.91, 0x151927, h)
  for (const s of [-1, 1]) {
    shapes.box(t.pos(0, s * 14.5, 6), 1.2, 13.6, 1.38, 0x202438, h)
    shapes.add('light', t.pos(-0.86, s * 14.5, 6.4), 0.34, 12.7, 0.04, 0xdbff30, h)
    for (let i = 0; i < 4; i++) {
      const z = -6 - 7.5 * i
      shapes.box(t.pos(z + 2.45, s * 3, 0.034), 3.5, 0.04, 0.18, 0xfff6de, -t.at(z).h)
    }
  }
  for (let i = 0; i < n; i += 16) {
    const p = t.at(i)
    for (const s of [-1, 1]) {
      const lane = t.bounds(i)[s === 1 ? 1 : 0] + s * rand() * 1.6
      if (rand() < 0.65)
        shapes.add('bush', t.pos(i, lane + s * 2, 0.2), 1.5 + rand() * 2, 1.25, 2, th.shade, -p.h)
    }
  }
  scenery(t, shapes, g)
  landmark(t, shapes, g)
  g.add(shapes.finish())
  return g
}
export function distant(t: Track) {
  const shapes = new Shapes(),
    rnd = random(36 + t.index),
    th = t.theme
  const sea = t.index === 5 || t.index === 1
  for (let i = 0; i < 105; i++) {
    const a = (TAU * i) / 105,
      r = 810 + rnd() * 158,
      height = 70 + 175 * rnd()
    const p = new T.Vector3(
      300 * Math.sign(t.path[t.steps >> 1].x) + Math.sin(a) * r,
      -35,
      Math.cos(a) * r - 90,
    )
    if (sea && i % 3 !== 0) continue
    shapes.add(t.index === 3 ? 'cone' : 'rock', p, 220, height * 1.7, 168, i % 2 ? th.rock : th.shade, a)
  }
  shapes.box(new T.Vector3(0, -28, 0), 4800, 1, 4800, sea ? 0x118fab : th.earth)
  return shapes.finish()
}

function landmark(t: Track, b: Shapes, scene: T.Group) {
  const { start, end } = t.passage
  const night = t.index === 2,
    steel = t.index === 4
  const color = [0xd85d26, 0xf1a31d, 0x27e9ff, 0x9e3330, 0xff6133, 0x159a9e][t.index]
  const lamp = night ? 0x32eeff : steel ? 0xff6826 : 0xfff3ba
  const tunnel = t.index === 0 || night || steel
  const shade = new T.MeshBasicMaterial({
    color: 0x090e23,
    transparent: true,
    opacity: night ? 0.21 : 0.46,
    depthWrite: false,
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  })
  if (tunnel) {
    const roof = new T.MeshLambertMaterial({ color: night ? 0x171b38 : 0x272f39, side: T.DoubleSide })
    const wall = new T.MeshLambertMaterial({ color: steel ? 0x583939 : 0x3d4454, side: T.DoubleSide })
    scene.add(strip(t, start, end, roof, () => [-20, 20, 13, 13], true))
    scene.add(strip(t, start, end, shade, () => [-16, 16, 0.073, 0.073]))
    for (const side of [-1, 1]) {
      const lane = (s: number) => t.bounds(s)[side > 0 ? 1 : 0] + side * 0.36
      scene.add(strip(t, start, end, wall, (s) => [lane(s), lane(s), -0.2, 13.5], true))
      const lit = new T.MeshBasicMaterial({ color: lamp, side: T.DoubleSide })
      scene.add(
        strip(t, start, end, lit, (s) => [lane(s) - side * 0.07, lane(s) - side * 0.07, 2.1, 2.34], true),
      )
      if (!night && !steel)
        for (let i = 0; i < 6; i++) {
          const s = start + i * 26
          b.add('rock', t.pos(s, side * 32, 7), 27, 32, 42, 0xb64e30, -t.at(s).h)
        }
    }
    for (let s = start; s <= end; s += 12) {
      const yaw = -t.at(s).h
      for (const k of [-1, 1]) {
        b.box(t.pos(s, k * 16, 7), 0.8, 13, 1.7, 0x202638, yaw)
        b.add(
          'light',
          t.pos(s, k * 15.55, 6.92),
          0.22,
          10,
          1.18,
          night && (s - start) % 24 ? 0xff32c9 : lamp,
          yaw,
        )
        b.add('light', t.pos(s, k * 8, 11.9), 4, 0.27, 1.2, lamp, yaw)
      }
      b.box(t.pos(s, 0, 12.47), 35, 0.84, 1.8, color, yaw)
    }
    const yaw = -t.at(start).h
    b.box(t.pos(start, 0, 15.6), 39, 6, 3, steel ? 0x403344 : 0x1a1f30, yaw)
    scene.add(
      sign(
        banner(steel ? 'Foundry 04' : night ? 'Hyperlink' : 'Echo tunnel', 'HAVOC RACING', t.theme.accent),
        26,
        4.5,
        t.pos(start - 1.64, 0, 15.5),
        yaw,
      ),
    )
    if (!night && !steel)
      for (let i = 0; i < 5; i++) {
        const s = start + 34 + i * 22
        b.add('rock', t.pos(s, 0, 20), 51, 10 + (i % 3) * 2, 47, t.theme.rock, -t.at(s).h)
      }
    return
  }
  for (let i = 0; i <= 24; i++) {
    const s = start + i * 6,
      yaw = -t.at(s).h
    const y = 6 + Math.pow((i - 12) / 12, 2) * 20
    for (const side of [-1, 1]) {
      const x = side * 16.36
      if (i === 0 || i === 24) {
        b.box(t.pos(s, x, 13), 2.2, 29, 3, color, yaw)
        b.add('light', t.pos(s, x, 27.7), 1, 0.53, 1, 0xff4422, yaw)
      }
      b.box(t.pos(s, x, y * 0.5), 0.21, y, 0.22, 0x363e52, yaw)
      if (i < 24) {
        const next = 6 + Math.pow((i + 1 - 12) / 12, 2) * 20
        const height = next - y + t.at(s + 6).y - t.at(s).y
        b.box(
          t.pos(s + 3, x, (y + next) * 0.5),
          0.58,
          0.63,
          Math.hypot(6, height) + 1,
          color,
          yaw,
          Math.atan2(height, 6),
        )
      }
    }
    if (i === 0 || i === 24) {
      for (const h of [21, 25]) b.box(t.pos(s, 0, h), 34, 1.85, 2.85, color, yaw)
      for (let k = -2; k <= 2; k++)
        b.box(t.pos(s, k * 6, 23), 0.72, 6, 0.77, color, yaw, 0, k % 2 ? 0.85 : -0.85)
      b.add('light', t.pos(s, 0, 19.97), 31, 0.21, 0.63, lamp, yaw)
      scene.add(strip(t, s, s + 3, shade, () => [-15, 15, 0.06, 0.06]))
    }
  }
}
