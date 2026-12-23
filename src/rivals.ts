import { clamp, delta, mix, neutral, styles, TAU, wrap } from './data'
import { Air } from './stunts'
import type { Race, Racer } from './race'

export function driveAI(race: Race, c: Racer) {
  const u = neutral(),
    track = race.track,
    level = race.level
  const n = track.length,
    t = wrap(c.s, n),
    p = track.at(t)
  const skill = level / 3
  const style = styles[c.id - 1]
  const dare = style === 'Daredevil'
  const technical = style === 'Technical'
  const aggressive = style === 'Aggressive'
  const defensive = style === 'Defensive'
  const look = clamp(14 + 0.54 * c.speed, 17, 52),
    ahead = track.at(t + look)
  const bend = delta(ahead.h - p.h)
  const tight = Math.max(Math.abs(ahead.turn), Math.abs(p.turn), Math.abs(track.at(t + look * 1.7).turn))
  let lane = ((c.id % 3) - 1) * 3 + Math.sin(t * 0.016 + c.id * 9) * (2.1 - 1.3 * skill)
  lane += clamp(bend * 6, -4, 4)
  const future = t + look
  if (style === 'Opportunist' && c.inventory.includes(-1)) {
    const box = race.boxes
      .filter((b) => b.cool <= 0 && b.s - t > 0 && b.s - t < 80)
      .sort((a, b) => Math.abs(a.lane - c.lane) - Math.abs(b.lane - c.lane))[0]
    if (box) lane = box.lane
  }
  if (defensive) {
    const pursuer = race.racers.find((r) => r !== c && !r.done && c.s - r.s > 6 && c.s - r.s < 27)
    if (pursuer) lane = mix(lane, pursuer.lane, 0.59)
  }
  const cut = track.branch(future)
  if ((c.id + c.lap) % 3 !== 0 && cut) lane = mix(lane, cut, clamp(Math.abs(cut) / 6))
  for (const r of track.ramps) {
    if (r.s > t && r.s - t < 125 && (dare || (!defensive && level > 0) || c.lap % 2 === 0))
      lane = mix(lane, r.lane, clamp((125 - r.s + t) / 48))
  }
  for (const h of race.hazards)
    if (h.cool <= 0 && h.s > t && h.s - t < 60 && Math.abs(lane - h.lane) < 4) lane = 0
  let front = Infinity,
    back = Infinity
  for (const r of race.racers) {
    if (r === c || r.done) continue
    const d = delta(r.s - c.s, n)
    if (d > 0) front = Math.min(front, d)
    else back = Math.min(back, -d)
    if (d > -3 && d < 26 && Math.abs(r.lane - lane) < 3.2 && !cut && !c.ram) {
      lane = r.lane + (r.lane > 1 ? -1 : r.lane < -1 ? 1 : c.id % 2 ? 1 : -1) * (aggressive ? 2.7 : 4.5)
    }
  }
  const [lo, hi] = track.bounds(wrap(future, n))
  const aim = track.pos(future, clamp(lane, lo + 3, hi - 3))
  const heading = Math.atan2(aim.x - c.x, c.z - aim.z)
  const error = delta(heading - c.heading)
  const turn = error * (3.18 + skill * 0.45) + bend * 0.65 - c.chassis.yaw * 0.21
  u.steer = clamp(turn / c.turning, -1, 1)
  const pace = [0.67, 0.82, 0.94, 1][level] + (c.id % 4) * 0.012
  const target = Math.min(
    c.max * pace + (c.boost ? 19 * Math.max(1, c.chassis.turbo.power) : 0),
    Math.sqrt((27 + skill * 16 + (technical ? 3 : 0)) / Math.max(0.001, tight)),
  )
  u.throttle = c.speed < target ? 1 : 0
  if (c.speed > target + 6 && tight > 0.009) u.brake = 0.67
  if(!c.high&&level>0&&c.speed>18){
    const inBend=Math.abs(p.turn)>.006||Math.abs(ahead.turn)>.008
    if(c.drift.direction){
      u.drift=inBend && c.drift.time<1.3+.9*skill && c.speed<target+3 && Math.abs(c.lane)<10.5 && c.drift.direction*bend>-.03
      if(u.drift)u.throttle=Math.max(u.throttle,.48)
    }else{
      u.drift=tight>.009 && Math.abs(u.steer)>.26&&Math.sign(bend)===Math.sign(u.steer)&&c.speed<=target+1
    }
  }
  if (c.air) {
    const seconds = (c.air.vy + Math.sqrt(c.air.vy ** 2 + 2 * c.air.gravity * Math.max(0, c.y - p.y))) / c.air.gravity
    const risk = dare ? 0.15 : technical ? -0.05 : 0
    // Only turn while there is time to finish the rotation and level out.
    const part = Math.min(1, Math.hypot(...c.air.arc) / TAU)
    const full = TAU / (Air.rate * c.spec.air)
    const longEnough = seconds > (1 - part) * full + (part < 0.04 ? 0.75 : 0.45) - risk
    if (longEnough && (level > 0 || dare) && !(level === 0 && c.air.count)) {
      u.stunt = true
      if (c.airPlan === 0 || c.airPlan === 3) u.roll = 1
      if (c.airPlan === 1 || c.airPlan === 3) u.pitch = c.id % 2 ? 1 : -1
      if (c.airPlan === 2) u.yaw = -1
    }
    u.steer = 0
  }
  if (!c.aiDelay) {
    const preferred = defensive ? 6 : aggressive ? 9 : -1
    const slot =
      preferred >= 0 && c.inventory.includes(preferred)
        ? c.inventory.indexOf(preferred)
        : c.inventory.findIndex((x) => x !== -1)
    if (slot !== -1) {
      const w = c.inventory[slot]
      u.rear = back < front && w !== 3 && w !== 8
      const near = Math.min(front, back)
      if (
        w === 0 ||
        (w === 6 && (!defensive || near < 48)) ||
        (w === 9 && near < 70) ||
        ((w === 3 || w === 8) && back < 110) ||
        ((w === 1 || w === 4) && near < 30) ||
        ([2, 5, 7].includes(w) && near < 145)
      )
        u.fire = slot
    }
  }
  return u
}
