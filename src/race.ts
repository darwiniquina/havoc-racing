import RAPIER from '@dimforge/rapier3d-compat'
import {
  cars,
  clamp,
  delta,
  neutral,
  personalities,
  random,
  weapons,
  wrap,
  type Controls,
  type Setup,
} from './data'
import { Track, halfRoad, type Point } from './track'
import { Air, Slide, levelFor, tier } from './stunts'
import { Attitude, rideHeight } from './attitude'
import { Chassis } from './chassis'
import { driveAI } from './rivals'

export const dt = 1 / 120
export interface Drop extends Point {
  cool: number
}
export interface Effect extends Point {
  id: number
  owner: number
  type: number
  life: number
  age: number
  dir: number
  target: number
  victims: Set<number>
}
export type Sound =
  | 'boost'
  | 'hit'
  | 'crash'
  | 'bump'
  | 'blast'
  | 'pickup'
  | 'jump'
  | 'land'
  | 'trick'
  | 'fire'
  | 'lap'
  | 'coin'
  | 'shield'
  | 'drift'
  | 'charge'
export interface Notice {
  text: string
  detail: string
  color: string
  time: number
}
export class Racer {
  body: RAPIER.RigidBody
  spec
  name: string
  s: number
  lane: number
  y: number
  x: number
  z: number
  heading: number
  speed = 0
  steer = 0
  kick = 0
  drift = new Slide()
  air: Air | null = null
  /** Leftover lean after touching down, until all four wheels are back on the road. */
  rest: Attitude | null = null
  tumbling = false
  chain = 0
  chainTime = 0
  chainKind = ''
  chainPower = 1
  topLevel = 0
  topChain = 0
  boostFull = 5
  private repeats = new Map<string, number>()
  /** 1 for a new trick, less for each recent repeat. Other tricks slowly make it fresh again. */
  freshness(name: string) {
    const seen = this.repeats.get(name) ?? 0
    for (const [k, n] of this.repeats) this.repeats.set(k, Math.max(0, n - 0.5))
    this.repeats.set(name, seen + 1)
    return Math.max(0.35, 0.78 ** seen)
  }
  loseBoost() {
    this.boost = this.chain = this.chainTime = 0
    this.chainPower = 1
    this.chainKind = ''
    this.chassis.boostStage = 0
  }
  slope = 0
  chassis = new Chassis()
  springSpeed = 0
  boost = 0
  shield = 0
  emp = 0
  ram = 0
  immunity = 0
  spin = 0
  stun = 0
  hit = 0
  stuck = 0
  lap = 1
  lastLap = 0
  lapTimes: number[] = []
  finish = Infinity
  inventory = [-1, -1]
  score = 0
  tricks = 0
  slides = 0
  airPlan = 0
  aiDelay = 0
  ai = neutral()
  constructor(
    public id: number,
    public model: number,
    public color: number,
    world: RAPIER.World,
    track: Track,
    grid: number,
  ) {
    this.spec = cars[model]
    this.name = id === 0 ? 'You' : personalities[id - 1]
    this.s = -6 - 7.5 * Math.floor(grid / 2)
    this.lane = grid % 2 === 0 ? -3 : 3
    const p = track.pos(this.s, this.lane)
    this.x = p.x
    this.z = p.z
    this.y = p.y
    this.heading = track.at(this.s).h
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(p.x, p.y + 0.72, p.z)
        .lockRotations()
        .enabledTranslations(true, false, true)
        .setCanSleep(false),
    )
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(1.02, 0.63, 2.13)
        .setMass(this.spec.mass*1300)
        .setFriction(0.07)
        .setRestitution(0.22),
      this.body,
    )
  }
  get done() {
    return this.finish < Infinity
  }
  get face() {
    return this.heading + this.chassis.slip
  }
  get max() {
    return this.spec.speed / 3.6
  }
  get turning() {return Chassis.turnLimit(this)}
  get high() {
    return this.air !== null
  }
}

export class Race {
  world = new RAPIER.World({ x: 0, y: 0, z: 0 })
  track: Track
  racers: Racer[] = []
  order: Racer[] = []
  player: Racer
  clock = 0
  laps: number
  boxes: Drop[] = []
  gates: Drop[] = []
  tokens: Drop[] = []
  hazards: Drop[] = []
  effects: Effect[] = []
  notice: Notice | null = null
  sound: (type: Sound) => void = () => {}
  end = false
  rnd
  warning = 0
  private fxId = 0
  private steps = 0
  constructor(
    readonly setup: Setup,
    seed = 1234,
  ) {
    this.rnd = random(seed)
    const { track, reverse, mode, car, color } = setup
    this.track = new Track(track, reverse)
    this.world.timestep = dt
    const count = mode === 'Showdown' ? 2 : mode === 'Championship' || mode === 'Quick Race' ? 8 : 1
    this.laps = mode === 'Showdown' ? 2 : mode === 'Time Trial' || count === 8 ? 3 : Infinity
    const tier = cars[car].tier
    for (let i = 0; i < count; i++) {
      const model = i === 0 ? car : tier * 4 + ((car + i) % 4)
      this.racers.push(
        new Racer(
          i,
          model,
          i === 0 ? color : (color + 3 * i) % 10,
          this.world,
          this.track,
          i === 0 ? count - 1 : i - 1,
        ),
      )
    }
    this.order = [...this.racers].reverse()
    this.player = this.racers[0]
    const drops = (p: Point) => ({ ...p, cool: 0 })
    if (setup.weapons && mode !== 'Time Trial' && mode !== 'Stunt Challenge')
      this.boxes = this.track.boxes.map(drops)
    this.gates = this.track.gates.map(drops)
    this.tokens = this.track.tokens.map(drops)
    this.hazards = this.track.hazards.map(drops)
  }
  get rank() {
    return this.order.indexOf(this.player) + 1
  }
  get level() {
    return this.setup.mode === 'Showdown' ? 3 : this.setup.difficulty
  }
  get coins() {
    return this.tokens.filter((t) => t.cool > 0).length
  }
  get best() {
    return this.player.lapTimes.reduce((a, b) => Math.min(a, b), Infinity)
  }
  free() {
    this.world.free()
  }
  say(text: string, detail = '', color = '#e3ff36', time = 1.45) {
    this.notice = { text, detail, color, time }
  }
  step(controls: Controls) {
    if (this.end) return
    this.clock += dt
    this.steps++
    if (this.notice && (this.notice.time -= dt) <= 0) this.notice = null
    this.warning = Math.max(0, this.warning - dt)
    for (const list of [this.boxes, this.hazards, this.gates])
      for (const p of list) if (p.cool > 0) p.cool -= dt
    if (this.track.index === 2) for (const h of this.hazards) h.s = wrap(h.s + dt * 22, this.track.length)
    for (const c of this.racers) {
      if (c.done) continue
      if (c.id && ((this.steps + c.id) % 4 === 0 || this.steps === 1)) c.ai = driveAI(this, c)
      const input = c.id ? c.ai : controls
      this.move(c, input)
      if (c.id) {
        input.fire = -1
        input.reset = false
      }
    }
    this.world.step()
    for (const c of this.racers) if (!c.done) this.resolve(c)
    this.attacks()
    this.order.sort((a, b) => a.finish - b.finish || b.s - a.s || a.id - b.id)
    if (this.player.done || (this.setup.mode === 'Stunt Challenge' && this.clock >= 120)) this.end = true
  }
  private recover(c: Racer) {
    c.lane = 0
    const p = this.track.pos(c.s)
    c.x = p.x
    c.y = p.y
    c.z = p.z
    c.heading = this.track.at(c.s).h
    c.speed = 7
    c.air = null
    c.drift = new Slide()
    c.chassis = new Chassis()
    c.rest = null
    c.tumbling = false
    c.kick = c.steer = c.spin = c.stun = c.stuck = 0
    c.loseBoost()
    c.immunity = 1
    if (!c.id) this.say('Recovered', 'Back on track')
  }
  private move(c: Racer, u: Controls) {
    const track = this.track
    if (u.reset || c.stuck > 2.4) this.recover(c)
    for (const k of ['hit', 'stun', 'spin', 'ram', 'shield', 'emp', 'boost', 'immunity', 'aiDelay'] as const)
      c[k] = Math.max(0, c[k] - dt)
    if (u.fire >= 0 && c.inventory[u.fire] >= 0) this.fire(c, u.fire, u.rear)
    const t = wrap(c.s, track.length),
      p = track.at(t)
    const side = track.branch(t)
    const rough = Math.abs(c.lane) > halfRoad + 0.6 && (!side || Math.abs(side - c.lane) > 5.7)
    const active = !c.air && !c.stun && !c.spin
    const m=c.chassis
    const oldStage=c.drift.stage
    const earned=c.drift.step(u,c.speed,active&&!rough&&!c.emp,m.slip,m.yaw,dt)
    if(c.drift.stage>oldStage&&!c.id)this.sound('charge')
    if(earned)this.payDrift(c,earned)
    // The chain waits while the next move is under way.
    if(c.chainTime&&!c.air&&!c.drift.stage&&!(c.chainTime=Math.max(0,c.chainTime-dt))){
      c.chain=0
      c.chainPower=1
      c.chainKind=''
    }
    c.steer += (u.steer - c.steer) * (1 - Math.exp(-dt * (u.steer ? 6.8 : 10.5)/Math.sqrt(c.spec.mass)))
    if (active) {
      const catchup=c.id&&this.setup.catchup?clamp((this.player.s-c.s)/165,-1,1)*.065:0
      m.wheels(c,u,p.h,delta(track.at(t+12).h-p.h)/12,rough,catchup,dt)
    } else if (c.air) {
      const a = c.air
      const before = a.count
      const height = Math.max(0, c.y - track.floor(t, c.lane))
      a.step(u, c.spec.air, dt, (a.vy + Math.sqrt(a.vy ** 2 + 2 * a.gravity * height)) / a.gravity)
      if (!c.id && a.count > before) this.sound('trick')
      c.y += dt * a.vy
      const err = delta(p.h - c.heading)
      c.heading +=
        dt * (clamp(err * 3.8 + p.turn * c.speed * 0.8, -1.75, 1.75) + (u.stunt ? 0 : c.steer * 0.33))
    } else {
      c.speed *= 1 - 1.25 * dt
      c.heading += delta(p.h - c.heading) * dt * 4
    }
    c.heading = delta(c.heading)
    c.kick *= 1 - 3.1 * dt
    const vx = Math.sin(c.heading) * c.speed + c.kick * Math.cos(p.h)
    const vz = -Math.cos(c.heading) * c.speed + c.kick * Math.sin(p.h)
    c.body.setTranslation({ x: c.x, y: c.y + 0.72, z: c.z }, true)
    c.body.setRotation({ x: 0, y: Math.sin(-c.face / 2), z: 0, w: Math.cos(-c.face / 2) }, true)
    const v=c.body.linvel()
    const mass=c.body.mass()
    c.body.applyImpulse({x:(vx-v.x)*mass,y:0,z:(vz-v.z)*mass},true)
  }
  private resolve(c: Racer) {
    const track = this.track,
      n = track.length
    const old = c.s,
      prev = wrap(old, n)
    const pos = c.body.translation(),
      v = c.body.linvel()
    const along = v.x * Math.sin(c.heading) - v.z * Math.cos(c.heading)
    const side = v.x * Math.cos(c.heading) + v.z * Math.sin(c.heading)
    const p0 = track.at(old)
    const error = along - c.speed - c.kick * Math.sin(c.heading - p0.h)
    const shove = side - c.kick * Math.cos(c.heading - p0.h)
    if (Math.abs(shove) + Math.abs(error) > 0.05) {
      c.speed += error
      c.kick = clamp(c.kick + shove, -21, 21)
      if (Math.abs(shove) + Math.abs(error) > 3){this.impact(c);if(Math.abs(shove)>5)c.drift.bad=true}
    }
    c.x = pos.x
    c.z = pos.z
    const next = track.project(pos.x, pos.z, c.s)
    c.s = next.s
    c.lane = next.lane
    const s = wrap(c.s, n)
    const p = track.at(c.s)
    const [left, right] = track.bounds(s)
    if (c.lane < left + 1 || c.lane > right - 1) {
      const sign = Math.sign(c.lane)
      const wall = clamp(c.lane, left + 1, right - 1)
      c.lane = wall
      const pt = track.pos(s, wall)
      c.x = pt.x
      c.z = pt.z
      const h = delta(c.heading - p.h)
      if (!c.hit) {
        c.speed *= clamp(1 - Math.abs(h) * 0.49, 0.47, 0.94)
        this.impact(c)
      }
      c.heading = p.h - sign * (c.speed < 0 ? -0.1 : 0.1)
      c.kick = -sign * 3
      c.steer = 0
      c.chassis.yaw=0
      c.drift.bad = true
      c.loseBoost()
    }
    if (!c.air) {
      const ramp = track.rampAt(prev, c.lane)
      if (ramp && s >= ramp.s && c.speed > 8) {
        c.y = p.y + ramp.rise
        // Leaving the ramp mid-drift cashes the charge in, so a drift can lead straight into a trick.
        const earned = c.drift.take(!c.drift.bad)
        if (earned) this.payDrift(c, earned)
        const push = clamp(c.speed / 44, 0.4, 1.16)
        c.air = new Air(ramp.launch * (push + clamp((c.speed - 51) / 60) * 0.24), c.rest ?? undefined)
        c.rest = null
        c.tumbling = false
        c.airPlan = Math.floor(this.rnd() * 4)
        if (!c.id) this.sound('jump')
      } else {
        c.y = track.floor(s, c.lane)
        // Four vertical probes intersect the height field at the tire contact patches.
        const axle = (ds: number) =>
          (track.floor(s + ds, c.lane - 0.82) + track.floor(s + ds, c.lane + 0.82)) * 0.5
        const grade = clamp((axle(1.4) - axle(-1.4)) / 2.8, -0.2, 0.24)
        c.springSpeed += ((grade - c.slope) * 100 - 15 * c.springSpeed) * dt
        c.slope += c.springSpeed * dt
      }
    } else if (c.air.vy < 0 && c.y + rideHeight - c.air.attitude.reach <= track.floor(s, c.lane)) {
      this.land(c)
      c.y = track.floor(s, c.lane)
    }
    if (!c.air && track.missing(s, c.lane)) {
      // A stalled jump returns to the intact lane at the same race distance.
      const g = track.gap!
      c.lane = g.right + g.left > 0 ? -6 : 6
      const safe = track.pos(s, c.lane)
      c.x = safe.x
      c.z = safe.z
      c.y = safe.y
      c.speed = 9
      c.heading = p.h
      c.stun = 0.42
      c.loseBoost()
      c.drift.bad = true
      this.impact(c)
      if (!c.id) this.say('Missed jump', 'Build speed before the ramp', '#ff8051')
    }
    if (c.rest) {
      if (c.tumbling && c.stun) c.rest.tumble(c.stun, dt)
      else {
        c.tumbling = false
        if (c.rest.settle(c.spec.mass, dt)) c.rest = null
      }
    }
    c.chassis.tick(c,dt)
    if (c.id && c.s - old < 0.015 && !c.air) c.stuck += dt
    else c.stuck = 0
    if (c.y - p.y < 2) this.collect(c, s)
    if (c.s >= c.lap * n) {
      c.lapTimes.push(this.clock - c.lastLap)
      c.lastLap = this.clock
      if (c.lap >= this.laps) {
        c.finish = this.clock
        c.body.setEnabled(false)
      } else {
        c.lap++
        if (!c.id && isFinite(this.laps)) {
          this.sound('lap')
          this.say(c.lap === this.laps ? 'Final lap' : `Lap ${c.lap} / ${this.laps}`)
        }
      }
    }
  }
  private impact(c: Racer, sound: Sound = 'hit') {
    if (!c.hit && !c.id) this.sound(sound)
    if(!c.hit)c.chassis.impact(.65)
    c.hit = 0.32
  }
  private addBoost(c: Racer, seconds: number) {
    c.boost += seconds
    c.boostFull = Math.max(5, c.boost)
  }
  /** Links moves made within a few seconds. Switching between drifts and tricks builds the most. */
  private link(c: Racer, kind: string) {
    c.chainPower = c.chain ? c.chainPower + (kind === c.chainKind ? 0.1 : 0.25) : 1
    c.chain++
    c.chainKind = kind
    c.chainTime = 4.5
    c.topChain = Math.max(c.topChain, c.chainPower)
    return c.chainPower
  }
  private payDrift(c: Racer, earned: number) {
    const power = this.link(c, 'drift')
    const stage = earned + Math.floor(power - 1)
    const level = tier(stage),
      seconds = level.duration * power
    c.chassis.release(stage)
    c.slides++
    c.topLevel = Math.max(c.topLevel, stage)
    this.addBoost(c, seconds)
    c.score += Math.round(seconds * 500)
    if (!c.id) {
      this.say(level.name + ' turbo', '+' + seconds.toFixed(2) + ' s boost' + (c.chain > 1 ? '  /  chain ×' + power.toFixed(2) : ''), level.color)
      this.sound('drift')
    }
  }
  private land(c: Racer) {
    const a = c.air!
    const fresh = a.count ? c.freshness(a.name) : 1
    const { quality, points, score } = a.land(fresh)
    c.chassis.landing(a.vy)
    c.slope = c.springSpeed = 0
    c.air = null
    c.rest = a.attitude
    // The road takes most of the spin; what is left rocks the car onto its wheels.
    for (const i of [0, 1, 2]) c.rest.w[i] *= quality === 'Crash' ? 0.8 : 0.4
    if (quality === 'Crash') {
      c.tumbling = true
      c.stun = 1.15
      c.speed *= 0.38
      c.loseBoost()
      this.impact(c, 'crash')
      if (!c.id) this.say('Wipeout', 'Release stunt earlier to level out', '#ff8051')
      return
    }
    if (quality === 'Rough') c.speed *= 0.78
    if (!points) {
      if (!c.id) this.sound('land')
      return
    }
    const power = this.link(c, 'trick')
    let stage = Math.max(1, levelFor(points * power)),
      seconds = tier(stage).duration * 1.4
    let bonus = ''
    // Harder tricks are likelier to win a surprise. Time Trial stays luck-free.
    if (this.setup.mode !== 'Time Trial' && points >= 2 && this.rnd() < Math.min(0.9, 0.15 + points * 0.11)) {
      const slot = this.boxes.length ? c.inventory.indexOf(-1) : -1
      const pick = Math.floor(this.rnd() * (slot >= 0 ? 5 : 4))
      if (pick === 0) {
        stage++
        seconds = tier(stage).duration * 1.4
        bonus = 'Level up'
      } else if (pick === 1) {
        seconds *= 1.5
        bonus = 'Long boost'
      } else if (pick === 2) {
        c.shield = Math.max(c.shield, 5)
        bonus = 'Shield'
      } else if (pick === 3) {
        c.ram = Math.max(c.ram, 4)
        bonus = 'Ram'
      } else {
        c.inventory[slot] = Math.floor(this.rnd() * weapons.length)
        bonus = weapons[c.inventory[slot]]
      }
    }
    const level = tier(stage)
    c.chassis.release(stage)
    this.addBoost(c, seconds)
    c.speed += 2 + Math.min(6, stage)
    c.tricks += a.count
    c.topLevel = Math.max(c.topLevel, stage)
    c.score += Math.round(score * power)
    if (!c.id) {
      this.sound('boost')
      if (bonus) this.sound('coin')
      this.say(
        a.name,
        [quality, level.name + ' +' + seconds.toFixed(1) + ' s', c.chain > 1 && 'chain ×' + power.toFixed(2), fresh < 0.9 && 'repeat', bonus && 'Bonus: ' + bonus]
          .filter(Boolean)
          .join('  /  '),
        level.color,
        2.4,
      )
    }
  }
  private collect(c: Racer, s: number) {
    const touch = (p: Drop, r = 2.35) =>
      p.cool <= 0 && Math.abs(s - p.s) < 2.1 && Math.abs(c.lane - p.lane) < r
    const slot = c.inventory.indexOf(-1)
    if (slot >= 0)
      for (const b of this.boxes)
        if (touch(b)) {
          b.cool = 3.6
          const trailing = this.order.indexOf(c) > 3
          const choices = trailing ? [0, 0, 2, 5, 6, 7, 9, 4, 1, 3, 8] : [3, 6, 8, 8, 1, 9, 4, 7, 2, 0, 5]
          c.inventory[slot] = choices[Math.floor(this.rnd() * choices.length)]
          if (!c.id) this.sound('pickup')
          break
        }
    if (!c.id)
      for (const t of this.tokens)
        if (touch(t)) {
          t.cool = Infinity
          c.score += 500
          this.sound('coin')
          this.say('Hidden badge', `${this.coins} / 3   +500 pts`)
        }
    for (const p of this.gates)
      if (touch(p, 5.8)) {
        p.cool = 10
        c.speed *= 0.96
        this.impact(c, 'bump')
      }
    for (const h of this.hazards)
      if (touch(h, 2.6)) {
        h.cool = 6
        if (!c.shield && !c.ram) {
          c.speed *= 0.62
          c.kick = -Math.sign(h.lane) * 8
          c.drift.bad = true
          this.impact(c, 'crash')
        }
      }
  }
  private damage(c: Racer, type: number, dir: number) {
    if (c.immunity || c.air || c.done) return
    if (c.shield) {
      if (!c.id) this.sound('shield')
      return
    }
    c.immunity = 2.2
    const strength = 1 / c.spec.armor
    if (type === 4) {
      c.emp = 2.45 * strength
      c.loseBoost()
    } else if (type === 5) {
      c.air = new Air(12, c.rest ?? undefined)
      c.rest = null
      c.tumbling = false
      c.speed *= 0.6
    } else {
      c.kick = dir * (type === 1 || type === 9 ? 19 : 10) * strength
      c.speed *= clamp(1 - (type === 1 ? 0.23 : 0.46) * strength, 0.38, 0.81)
      c.spin = type === 3 || type === 8 ? 0.8 : 0
      c.stun = (type === 1 ? 0.12 : 0.38) * strength
      c.drift.bad = true
      c.loseBoost()
    }
    this.impact(c, 'blast')
    if (!c.id) this.say(weapons[type] + ' hit', type === 4 ? 'Engine disrupted' : '', '#ff8f62')
  }
  private fire(c: Racer, slot: number, rear: boolean) {
    const type = c.inventory[slot]
    c.inventory[slot] = -1
    c.aiDelay = 2 + this.rnd() * 3
    if (!c.id) this.sound(type === 0 ? 'boost' : type === 6 ? 'shield' : 'fire')
    if (type === 0) {
      this.addBoost(c, 3)
      return
    }
    if (type === 6) {
      c.shield = 6
      return
    }
    if (type === 9) {
      c.ram = 5
      return
    }
    const dir = rear ? -1 : 1
    const victim = this.racers
      .filter((r) => r !== c && !r.done && delta(r.s - c.s, this.track.length) * dir > 0)
      .sort(
        (a, b) =>
          Math.abs(delta(a.s - c.s, this.track.length)) - Math.abs(delta(b.s - c.s, this.track.length)),
      )[0]
    const trap = type === 3 || type === 8
    this.effects.push({
      id: this.fxId++,
      owner: c.id,
      type,
      s: c.s + (trap ? -4 : 0),
      lane: c.lane,
      life: trap ? 14 : type === 1 || type === 4 ? 0.57 : 4,
      age: 0,
      dir,
      target: victim?.id ?? -1,
      victims: new Set(),
    })
  }
  private attacks() {
    const n = this.track.length
    for (const c of this.racers)
      if (c.ram && !c.done) {
        for (const r of this.racers)
          if (r !== c && Math.abs(r.lane - c.lane) < 2.7 && Math.abs(delta(r.s - c.s, n)) < 5)
            this.damage(r, 9, Math.sign(r.lane - c.lane) || 1)
      }
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i],
        type = e.type
      e.age += dt
      e.life -= dt
      const ring = type === 1 || type === 4
      if (!ring && type !== 3 && type !== 8) {
        e.s += e.dir * dt * (type === 2 ? 112 : type === 7 ? 96 : 82)
        const target = this.racers[e.target]
        if (target && type !== 7) e.lane += clamp(target.lane - e.lane, -20 * dt, 20 * dt)
      }
      const radius = ring ? e.age * (type === 4 ? 100 : 65) : type === 5 ? 6 : type === 7 ? 10 : 2.7
      for (const r of this.racers) {
        if (r.id === e.owner || e.victims.has(r.id) || r.done) continue
        const ds = delta(r.s - e.s, n),
          dl = r.lane - e.lane
        if (!r.id && type === 2 && e.target === 0 && Math.abs(ds) < 95 && ds * e.dir > 0) this.warning = 0.4
        if (Math.abs(ds) < (type === 7 ? 3 : radius + 1) && Math.abs(dl) < radius) {
          this.damage(r, type, Math.sign(dl) || 1)
          e.victims.add(r.id)
          if (type === 2 || type === 8) {
            e.life = 0
            break
          }
        }
      }
      if (e.life <= 0) this.effects.splice(i, 1)
    }
  }
}
