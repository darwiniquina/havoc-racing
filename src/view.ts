import {pit} from './garage'
import {gold,sparkColors} from './stunts'
import {coarse} from './touch'
import * as T from 'three'
import { Track } from './track'
import { clamp, delta, wrap } from './data'
import { badge, chevrons, dispose, radial } from './art'
import { circuit, distant, lighting } from './world'

import { CarView } from './car'
import type { Race, Drop, Effect } from './race'
import type { Racer } from './race'

class ParticleStream {
  private positions = new Float32Array(210 * 3).fill(-900)
  private velocity = new Float32Array(210 * 3)
  private life = new Float32Array(210)
  private cursor = 0
  private cloud: T.Points
  constructor(scene: T.Scene, color: number, size: number, hot=false) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.BufferAttribute(this.positions, 3).setUsage(T.DynamicDrawUsage))
    this.cloud = new T.Points(
      geo,
      new T.PointsMaterial({
        color,
        size,
        map: radial(hot?'#ffffffff':size>1?'#ffffff35':'#ffffffae','#ffffff00'),
        blending:hot?T.AdditiveBlending:T.NormalBlending,toneMapped:false,
        transparent: true,
        depthWrite: false,
      }),
    )
    this.cloud.frustumCulled = false
    scene.add(this.cloud)
  }
  emit(p: T.Vector3, amount: number, spark = false) {
    for (let i = 0; i < amount; i++) {
      const k = this.cursor++ % this.life.length
      p.toArray(this.positions, k * 3)
      const speed = spark ? 15 : 4
      this.velocity[k * 3] = (Math.random() - 0.5) * speed
      this.velocity[k * 3 + 1] = Math.random() * speed * 0.42
      this.velocity[k * 3 + 2] = (Math.random() - 0.5) * speed
      this.life[k] = Math.random() * 0.37 + 0.19
    }
  }
  update(dt: number) {
    for (let k = 0; k < this.life.length; k++) {
      if (this.life[k] <= 0) continue
      this.life[k] -= dt
      for (let j = k * 3; j < k * 3 + 3; j++) this.positions[j] += this.velocity[j] * dt
      if (this.life[k] <= 0) this.positions[k * 3 + 1] = -900
    }
    this.cloud.geometry.attributes.position.needsUpdate = true
  }
}
export class View {
  renderer: T.WebGLRenderer
  scene = new T.Scene()
  camera = new T.PerspectiveCamera(50, 1, 0.1, 1050)
  private sun!:T.DirectionalLight
  private trailLights:ParticleStream[]=[]
  private hero?: CarView
  private studio?:ReturnType<typeof pit>
  private grid: CarView[] = []
  private race?: Race
  private drops: { mesh: T.Mesh; drop: Drop; bob: boolean }[] = []
  private fx = new Map<number, T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>>()
  private smoke!: ParticleStream
  private sparks!: ParticleStream
  private tracks!: T.InstancedMesh
  private skid = 0
  private lastSkid = -1
  private angle = 0
  private tilt = 0
  private rotation = 0
  private reduced = false
  private quality = 1
  private time = 0

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    })
    this.renderer.toneMapping=T.ACESFilmicToneMapping
    this.renderer.toneMappingExposure=1.07
    this.renderer.shadowMap.type=T.PCFSoftShadowMap
    this.resize()
    window.addEventListener('resize', () => this.resize())
  }
  resize(quality = this.quality) {
    this.quality = quality
    if(this.studio)this.studio.mirror.visible=quality>0
    this.renderer.shadowMap.enabled=quality>0
    const w = innerWidth,
      h = innerHeight
    this.renderer.setPixelRatio(
      Math.min(
        devicePixelRatio,
        // Phones report few, dense pixels, so the desktop caps would look blurry there.
        (coarse() ? [1.3, 1.8, 2.4] : [0.78, 1.12, 1.65])[quality],
        Math.sqrt([875000, 1800000, 3550000][quality] / (w * h)),
      ),
    )
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    if (this.race) this.renderer.render(this.scene, this.camera)
  }
  setMotion(reduced: boolean) {
    this.reduced = reduced
  }
  private clear() {
    this.studio?.mirror.dispose()
    this.studio?.reflections.dispose()
    this.studio=undefined
    dispose(this.scene)
    this.grid = []
    this.hero = undefined
    this.race = undefined
    this.drops = []
    this.fx.clear()
    this.skid = 0
    this.lastSkid = -1
    this.tilt = 0
    this.camera.clearViewOffset()
  }
  garage(model: number, color: number) {
    if (!this.hero) {
      this.clear()
      const t = new Track(0)
      Object.assign(t.theme, { sky: 0x254395, horizon: 0xffaa66, sun: 0xffea83, light: 0xffe2cd })
      this.sun = lighting(this.scene,t,true)
      this.studio=pit(this.scene,this.renderer,this.quality)
    }
    if (this.hero?.model === model && this.hero.color === color) return
    if (this.hero) {
      this.scene.remove(this.hero.root)
      dispose(this.hero.root)
    }
    this.hero = new CarView(model, color)
    this.scene.add(this.hero.root)
    this.rotation = 0
  }
  rotate(y: number) {
    this.rotation += y
  }
  start(r: Race) {
    this.clear()
    this.race = r
    const t = r.track
    this.sun = lighting(this.scene, t)
    this.scene.add(circuit(t), distant(t))
    this.angle = r.player.heading
    this.camera.fov = 65
    for (const c of r.racers) {
      const v = new CarView(c.model, c.color)
      this.grid.push(v)
      this.scene.add(v.root)
    }
    const pickup = [0, 1].map(
      (i) =>
        new T.MeshBasicMaterial({ map: badge(i), transparent: true, alphaTest: 0.32, side: T.DoubleSide }),
    )
    const panel = new T.PlaneGeometry(2.4, 2.4)
    const shortcut = new T.MeshBasicMaterial({ map: chevrons(true) })
    for (const list of [r.boxes, r.tokens, r.hazards, r.gates])
      for (const p of list) {
        const token = list === r.tokens,
          gate = list === r.gates,
          bob = list === r.boxes || token
        const m = bob
          ? new T.Mesh(panel, pickup[+token])
          : new T.Mesh(
              new T.BoxGeometry(gate ? 10 : 2.65, gate ? 1.65 : 2.35, gate ? 0.33 : 2.6),
              new T.MeshLambertMaterial({ color: gate ? 0xd8964b : 0xf4411b }),
            )
        m.position.copy(t.pos(p.s, p.lane, bob ? 1.68 : 1.1))
        m.rotation.y = -t.at(p.s).h
        if (gate) {
          for (let j = -2; j <= 2; j++) {
            const arrow = new T.Mesh(new T.PlaneGeometry(1.22, 1.7), shortcut)
            arrow.position.set(j * 1.9, 0, 0.22)
            arrow.rotation.z = Math.PI / 2
            m.add(arrow)
          }
        } else if (!bob && t.index === 2) {
          m.geometry.dispose()
          m.geometry = new T.BoxGeometry(2.18, 1.02, 4.3)
          m.material = new T.MeshLambertMaterial({ color: 0xff8c21 })
          const part = (x: number, y: number, z: number, w: number, h: number, d: number, c: number) => {
            const block = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: c }))
            block.position.set(x, y, z)
            m.add(block)
          }
          part(0, 0.68, 0.05, 1.89, 0.57, 2.64, 0x151932)
          part(0, 1, 0.05, 1.98, 0.1, 2.69, 0xff9a31)
          part(0, 1.2, 0.05, 1.03, 0.32, 0.48, 0xffec8f)
          for (const k of [-1, 1]) {
            part(k * 0.71, 0.18, 2.16, 0.59, 0.16, 0.05, 0xff1942)
            for (const j of [-1, 1]) part(k, -0.32, 1.41 * j, 0.31, 0.89, 0.82, 0x0d0920)
          }
        } else if (!bob) {
          for (let j = 0; j < 2; j++) {
            const line = new T.Mesh(
              new T.BoxGeometry(gate ? 10.1 : 2.7, 0.23, gate ? 0.39 : 2.65),
              new T.MeshBasicMaterial({ color: gate ? 0x32201c : 0xffeca5 }),
            )
            line.position.y = j - 0.5
            m.add(line)
          }
        }
        this.drops.push({ mesh: m, drop: p, bob })
        this.scene.add(m)
      }
    this.smoke = new ParticleStream(this.scene, 0xdeddd1, 1.67)
    this.trailLights=sparkColors.map(c=>new ParticleStream(this.scene,new T.Color(c).getHex(),.245,true))
    this.sparks = new ParticleStream(this.scene, 0xffb41c, 0.33)
    this.tracks = new T.InstancedMesh(
      new T.PlaneGeometry(0.31, 1.45).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({
        color: 0x1b1720,
        transparent: true,
        opacity: 0.64,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
      550,
    )
    this.tracks.count = 0
    this.tracks.frustumCulled = false
    this.scene.add(this.tracks)
  }
  private effect(e: Effect) {
    let m = this.fx.get(e.id)
    const ring = e.type === 1 || e.type === 4
    if (!m) {
      const geo = ring
        ? new T.TorusGeometry(1, 0.025, 5, 48).rotateX(Math.PI / 2)
        : e.type === 5
          ? new T.ConeGeometry(3.2, 10, 10).rotateX(Math.PI)
          : e.type === 7
            ? new T.BoxGeometry(19, 0.75, 1)
            : e.type === 3
              ? new T.CylinderGeometry(2.25, 2.25, 0.13, 16)
              : new T.IcosahedronGeometry(0.75, 1)
      m = new T.Mesh(
        geo,
        new T.MeshBasicMaterial({
          color: [0, 0xffce19, 0xff3212, 0x080719, 0x46dcff, 0xd9f5ff, 0, 0xff7313, 0xf63428][e.type],
          transparent: e.type === 5 || ring,
          opacity: 0.69,
          wireframe: e.type === 5,
        }),
      )
      this.fx.set(e.id, m)
      this.scene.add(m)
    }
    m.position.copy(this.race!.track.pos(e.s, e.lane, e.type === 5 ? 5 : e.type === 3 ? 0.12 : 1))
    m.rotation.y = -this.race!.track.at(e.s).h + (e.type === 5 ? e.age * 11 : 0)
    if (ring) m.scale.setScalar(e.age * (e.type === 1 ? 65 : 100))
  }
  private follow(c: Racer, dt: number, rear: boolean, cam: number) {
    const t = this.race!.track,
      road = t.at(c.s)
    const a = delta(c.heading - road.h)
    const desired = c.heading - clamp(a,-.95,.95)*.19 + c.chassis.slip*.21
    this.angle += delta(desired - this.angle) * (1 - Math.exp(-dt * 9))
    const target = (rear ? Math.PI : 0) + this.angle
    const dx = Math.sin(target),
      dz = -Math.cos(target)
    const air = c.air ? clamp((c.y - road.y) / 4) : 0
    const inertia=this.reduced?0:clamp(c.chassis.acceleration*.027,-.44,.68)
    const dist = [7.58, 10.95, 5.5][cam] + air * 2.55+inertia
    const up = [3.03, 5.1, 2.1][cam] + air * 2.06+ (this.reduced?0:c.chassis.heave.pos*.54)
    const shake = this.reduced ? 0 : c.hit * 0.43
    const fov = [64, 61, 69][cam] + (this.reduced ? 0 : clamp(c.speed / 77) * 7 + (c.boost ? 4 + Math.min(8, c.chassis.boostStage) * 1.1 : 0) + air * 3)
    const camY = c.y + up
    const pitch =
      clamp((t.at(c.s + (rear ? -1 : 1) * 17).y - road.y) / 17, -0.13, 0.13) * (1 - air) - air * 0.18
    this.tilt += (pitch - this.tilt) * (1 - Math.exp(-dt * 5))
    this.camera.position.set(
      c.x - dx * dist,
      Math.max(camY - this.tilt * dist, t.at(c.s - dist).y + 1.8) + shake * Math.sin(this.time * 83),
      c.z - dz * dist,
    )
    this.camera.lookAt(
      c.x + dx * 8 + (this.reduced ? 0 : shake * Math.cos(this.time * 75)),
      c.y + 1.26 + this.tilt * 8,
      c.z + dz * 8,
    )
    if(!this.reduced)this.camera.rotateZ(-c.chassis.roll.pos*.24)
    this.camera.fov += (fov - this.camera.fov) * (1 - Math.exp(-dt * 4))
    this.camera.updateProjectionMatrix()
  }
  private trail(c: Racer, dt: number) {
    if (dt <= 0) return
    const pos = new T.Vector3(c.x, c.y + 0.24, c.z)
    if (c.hit > 0.17) this.sparks.emit(pos, 6, true)
    const stage = c.chassis.boostStage
    // Gold and Fire leave burning tire tracks for as long as the boost lasts.
    if (!c.air && c.boost && stage >= gold)
      for (const side of [-1, 1]) {
        const tire = new T.Vector3(c.x + Math.cos(c.face) * side - Math.sin(c.face) * 1.5, c.y + 0.14, c.z + Math.sin(c.face) * side + Math.cos(c.face) * 1.5)
        this.trailLights[Math.min(stage, sparkColors.length) - 1].emit(tire, c.id ? 1 : Math.min(6, stage - 1))
        if (stage > gold) this.trailLights[gold - 1].emit(tire, 1)
      }
    if (c.air || Math.abs(c.speed) < 9 || (!c.drift.direction && Math.abs(c.lane) < 12 && !c.spin)) return
    for(const side of [-1,1]){
      const tire=new T.Vector3(c.x+Math.cos(c.face)*side-Math.sin(c.face)*1.43,c.y+.17-c.slope*1.42,c.z+Math.sin(c.face)*side+Math.cos(c.face)*1.43)
      this.smoke.emit(tire,1)
      if(c.drift.stage)this.trailLights[Math.min(c.drift.stage,sparkColors.length)-1].emit(tire,c.id?1:Math.min(8,3+c.drift.stage))
    }
    if (c.id || Math.abs(c.s - this.lastSkid) < 0.68) return
    this.lastSkid = c.s
    for (const s of [-1, 1]) {
      const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(c.slope, -c.heading, 0, 'YXZ'))
      m.setPosition(
        c.x + s * Math.cos(c.face) * 0.96 - Math.sin(c.face) * 1.43,
        c.y + 0.052 - c.slope * 1.43,
        c.z + s * Math.sin(c.face) * 0.96 + Math.cos(c.face) * 1.43,
      )
      this.tracks.setMatrixAt(this.skid++ % 550, m)
    }
    this.tracks.count = Math.min(this.skid, 550)
    this.tracks.instanceMatrix.needsUpdate = true
  }
  draw(dt: number, rear = false, cam = 0) {
    this.time += dt
    const r = this.race
    if (r) {
      const t = r.track
      r.racers.forEach((c, i) => {
        const v = this.grid[i]
        v.root.visible = !c.done || i === 0
        v.sync(c, t.floor(c.s, c.lane), dt, r.clock)
        v.shadow.visible = !t.missing(wrap(c.s, t.length), c.lane)
        this.trail(c, dt)
      })
      this.smoke.update(dt)
      for(const sparks of this.trailLights)sparks.update(dt)
      this.sparks.update(dt)
      this.follow(r.player, dt, rear, cam)
      for (const { mesh, drop, bob } of this.drops) {
        if (mesh.visible && drop.cool > 0 && !bob) this.sparks.emit(mesh.position, 32, true)
        mesh.visible = drop.cool <= 0
        if (mesh.visible && t.index === 2 && r.hazards.includes(drop)) {
          mesh.position.copy(t.pos(drop.s, drop.lane, 0.77))
          mesh.rotation.y = -t.at(drop.s).h
        }
        if (bob && mesh.visible) {
          mesh.position.y = t.at(drop.s).y + 1.77 + 0.24 * Math.sin(this.time * 3 + drop.s)
          mesh.quaternion.copy(this.camera.quaternion)
        }
      }
      for (const e of r.effects) this.effect(e)
      for (const [id, o] of this.fx)
        if (!r.effects.some((e) => e.id === id)) {
          this.scene.remove(o)
          o.geometry.dispose()
          o.material.dispose()
          this.fx.delete(id)
        }
    } else if (this.hero) {
      const a = this.reduced ? 0 : Math.sin(this.time * 0.28)
      const small = innerWidth < 800 || innerHeight > innerWidth
      this.hero.root.rotation.y = this.rotation + a * 0.068
      this.camera.position.set(-5.52, 1.55 + a * 0.15, -6.71)
      this.camera.fov = small ? 42 : Math.max(28, (32 * 1.7) / this.camera.aspect)
      this.camera.setViewOffset(
        innerWidth,
        innerHeight,
        innerWidth * (small ? -0.135 : -0.185),
        innerHeight * (small ? -0.01 : -0.015),
        innerWidth,
        innerHeight,
      )
      this.camera.lookAt(0, 1.04, 0)
    }
    if(r){
      const c=r.player
      const p=r.track.pos(c.s+16,c.lane*.55,3)
      // Keep the near-field shadow map centered on the moving race pack.
      this.sun.target.position.copy(p)
      this.sun.position.copy(p).add(new T.Vector3(r.track.index===4?-77:56,79,42))
    }
    this.renderer.render(this.scene, this.camera)
  }
}
