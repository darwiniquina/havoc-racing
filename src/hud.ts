import { fire, gold, levelFor, tier } from './stunts'
import { clamp, delta, timeText, weapons, wrap } from './data'
import { icon } from './icons'
import { keyName, padNames } from './input'
import { touchMarkup, touchNames } from './touch'
import type { Race } from './race'
import type { Save } from './save'
import type { Track } from './track'

export function mapCanvas(canvas: HTMLCanvasElement, t: Track) {
  const x = t.path.map((p) => p.x),
    z = t.path.map((p) => p.z)
  const startX = Math.min(...x),
    startZ = Math.min(...z)
  const w = Math.max(...x) - startX,
    h = Math.max(...z) - startZ
  const scale = Math.min((canvas.width - 38) / w, (canvas.height - 38) / h)
  const X = (px: number) => canvas.width * 0.5 + (px - startX - w / 2) * scale
  const Y = (pz: number) => canvas.height * 0.5 + (pz - startZ - h / 2) * scale
  const c = canvas.getContext('2d')!
  const path = new Path2D()
  for (const p of t.path) path.lineTo(X(p.x), Y(p.z))
  path.closePath()
  return (r?: Race) => {
    c.clearRect(0, 0, canvas.width, canvas.height)
    c.lineJoin = 'round'
    c.strokeStyle = '#111423cb'
    c.lineWidth = 15
    c.stroke(path)
    c.strokeStyle = '#ffffffde'
    c.lineWidth = 7
    c.stroke(path)
    for (const cut of t.cuts) {
      c.beginPath()
      c.lineWidth = 2.6
      c.strokeStyle = '#19eed4'
      for (let i = -100; i <= 100; i += 6) {
        const p = t.pos(cut.s + i, t.branch(cut.s + i))
        c.lineTo(X(p.x), Y(p.z))
      }
      c.stroke()
    }
    c.fillStyle = '#ef5842'
    c.fillRect(X(0) - 10, Y(0) - 4, 20, 8)
    if (!r) return
    for (let i = r.racers.length - 1; i >= 0; i--) {
      const v = r.racers[i]
      c.beginPath()
      c.arc(X(v.x), Y(v.z), v.id ? 7 : 11, 0, Math.PI * 2)
      c.fillStyle = v.id ? '#ff5733' : '#e2ff27'
      c.fill()
      c.lineWidth = 3
      c.strokeStyle = '#151323'
      c.stroke()
    }
  }
}
export class Hud {
  private nodes: Record<string, HTMLElement> = {}
  private drawMap
  private last = 0
  private hud: Element
  private key
  constructor(
    root: HTMLElement,
    private r: Race,
    save: Save,
    pad: boolean,
    private touch: boolean,
  ) {
    const mode = r.setup.mode,
      timed = mode === 'Stunt Challenge',
      solo = r.racers.length === 1
    const key = (this.key = (i: number) => (touch ? touchNames[i] : pad ? padNames[save.pad[i]] || 'R stick' : keyName(save.keys[i])))
    root.innerHTML = `<div class="hud">${touch ? touchMarkup : ''}
     <div class="raceinfo dark"><div><small>${solo ? 'Score' : 'Position'}</small><b id="position"></b></div>
     <div><small>${timed ? 'Time left' : mode === 'Free Ride' ? 'Badges' : 'Lap'}</small><b id="lap"></b></div>
     <div><small>${mode === 'Time Trial' ? 'Lap time' : 'Time'}</small><strong id="time"></strong></div></div>
     <button class="pause dark" ${touch ? 'data-tap="18"' : 'data-action="pause"'} aria-label="Pause">${icon('pause')}</button>
     <canvas class="map" width="350" height="250"></canvas>
     <div class="signal" id="signal"></div><div id="callout"><b></b><span></span><div id="gauge"><i></i></div></div>
     <div id="chain"><b></b><span></span><i></i></div>
     <div id="hint"></div><div id="warning"></div>
     <div class="items">${r.boxes.length ? [0, 1].map((i) => `<div class="item dark"${touch ? ` data-tap="${12 + i}"` : ''}>${touch ? '' : `<kbd>${key(12 + i)}</kbd>`}<b id="item${i}">Empty</b></div>`).join('') : ''}</div>
     <div class="dash dark"><div id="status"></div>
     <div class="revs"><i id="rpm"></i></div><div class="instruments"><em id="gear"></em><b id="speed"></b><small>km/h</small></div>
     <div class="meter"><i id="nitro"></i></div><div class="boostlabel"><span id="boostname">Boost</span><span id="boost"></span></div></div>
     <div id="rush"></div></div>`
    for (const el of root.querySelectorAll<HTMLElement>('[id]')) this.nodes[el.id] = el
    this.hud = root.firstElementChild!
    this.drawMap = mapCanvas(root.querySelector('canvas')!, r.track)
  }
  private put(id: string, v: string) {
    const el = this.nodes[id]
    if (el.textContent !== v) el.textContent = v
  }
  update(count: number) {
    const r = this.r,
      c = r.player,
      mode = r.setup.mode,
      air = c.air,
      t = r.track,
      s = wrap(c.s, t.length),
      d = this.nodes
    const key = this.key
    const solo = r.racers.length === 1
    this.hud.classList.toggle('flying', !!air)
    this.put('position', solo ? c.score.toLocaleString() : r.rank + ' / ' + r.racers.length)
    this.put(
      'lap',
      mode === 'Stunt Challenge'
        ? Math.ceil(120 - r.clock).toString() + 's'
        : mode === 'Free Ride'
          ? r.coins + ' / 3'
          : c.lap + ' / ' + r.laps,
    )
    this.put('time', timeText(r.clock - (mode === 'Time Trial' ? c.lastLap : 0)))
    this.put(
      'speed',
      Math.round(Math.abs(c.speed) * 3.6)
        .toString()
        .padStart(3, '0'),
    )
    this.put('gear',c.speed<-.1?'R':c.speed<.1?'N':String(c.chassis.gear))
    d.rpm.style.transform='scaleX('+clamp(c.chassis.rpm/7300)+')'
    d.rpm.style.background=c.chassis.rpm>6450?'#ff5136':'#ffffff'
    d.nitro.style.background=c.chassis.boostStage?c.chassis.turbo.color:''
    const level = c.chassis.boostStage
    this.put('boostname', c.boost && level ? c.chassis.turbo.name : 'Boost')
    d.boostname.style.color = c.boost && level ? c.chassis.turbo.color : ''
    this.put('boost', c.boost > 0 ? c.boost.toFixed(1) + ' s' : '')
    d.nitro.style.transform = `scaleX(${clamp(c.boost / c.boostFull)})`
    d.rush.classList.toggle('active', !!c.boost)
    d.rush.classList.toggle('blaze', !!c.boost && level >= gold)
    d.rush.style.color = level ? c.chassis.turbo.color : ''
    d.chain.classList.toggle('active', c.chain > 1)
    if (c.chain > 1) {
      const [mult, label, bar] = d.chain.children as unknown as HTMLElement[]
      const text = '×' + c.chainPower.toFixed(2)
      if (mult.textContent !== text) mult.textContent = text
      const linked = c.chain + ' linked'
      if (label.textContent !== linked) label.textContent = linked
      bar.style.transform = `scaleX(${clamp(c.chainTime / 4.5)})`
    }
    this.put(
      'status',
      c.emp
        ? 'EMP'
        : c.shield
          ? 'Shield  ' + c.shield.toFixed(1)
          : c.ram
            ? 'Ram  ' + c.ram.toFixed(1)
            : c.speed < 0
              ? 'Reverse'
              : '',
    )
    for (let i = 0; i < 2 && r.boxes.length; i++) {
      const el = d['item' + i]
      this.put('item' + i, weapons[c.inventory[i]] || 'Empty')
      el.parentElement!.classList.toggle('full', c.inventory[i] >= 0)
    }
    const go = count > 0 ? String(Math.ceil(count)) : r.clock < 0.74 ? 'GO!' : ''
    this.put('signal', go)
    const wrong = c.speed > 4 && Math.abs(delta(c.heading - t.at(s).h)) > 2.1
    this.put('warning', r.warning ? 'Seeker incoming' : wrong ? 'Wrong way' : '')
    const call = d.callout,
      head = call.firstElementChild!,
      sub = call.children[1],
      gauge = d.gauge
    gauge.hidden = !!go || (!air && !c.drift.direction)
    const slide = c.drift.direction
    gauge.classList.toggle("drifting",!!slide&&!air)
    let title = '',
      detail = '',
      color = '#e1ff2c',
      blaze = false
    if (!go) {
      if (air) {
        title = air.name
        const left = Math.max(0, Math.min(9, air.left))
        const reward = tier(Math.max(1, levelFor(air.complexity * c.chainPower)))
        if (air.count) color = reward.color
        const level = air.misalignment < 0.5
        if (left < 0.9 && !level) color = '#ff8051'
        detail =
          air.count || left < 0.9
            ? (air.count ? reward.name + ' boost   /   complexity ' + air.complexity.toFixed(1) + '   /   ' : '') +
              left.toFixed(1) + ' s   /   ' + (level ? 'Level' : 'Release to level')
            : key(5) + ' + direction to flip'
        const bar = gauge.firstElementChild as HTMLElement
        bar.style.transform = 'scaleX(' + clamp(left / (left + air.elapsed)) + ')'
        bar.style.background = level ? '#6dfde7' : color
      } else if (slide) {
        const stage=c.drift.stage
        const now=tier(stage),next=tier(stage+1)
        color=now.color
        title=stage?now.name+' charged':'Drifting'
        detail=Math.round(Math.abs(c.chassis.slip)*57.3)+'°   /   '+(stage?'Release '+key(4)+'   +'+now.duration.toFixed(1)+' s, or hold for '+next.name:'Hold '+key(4)+' through the turn')
        const bar=gauge.firstElementChild as HTMLElement
        // The bar fills toward the next level, in that level's colour, then starts over.
        bar.style.transform='scaleX('+clamp((c.drift.charge-now.charge)/(next.charge-now.charge))+')'
        bar.style.background=next.color
        blaze=stage>=gold
      } else if (r.notice) {
        title = r.notice.text
        detail = r.notice.detail
        color = r.notice.color
        blaze = color === tier(gold).color || color === tier(fire).color
      }
    }
    if (head.textContent !== title) head.textContent = title
    sub.textContent = detail
    call.style.color = color
    call.classList.toggle('blaze', blaze)
    let hint = ''
    if (!air && !slide && !title) {
      if (count > 0 || (c.speed === 0 && r.clock < 12))
        hint = this.touch
          ? 'Hold Gas    •    Hold Drift and steer to slide'
          : key(0) + '  Accelerate    •    ' + key(4) + ' + turn  Drift'
      else if (c.lap === 1 && t.ramps.some((r) => r.s > s && r.s - s < 100)) {
        hint = 'In air   ' + key(5) + ' + ' + key(7) + '  Backflip    •    Release before landing'
      } else if (c.lap === 1 && r.clock < 24 && Math.abs(t.at(s + 65).turn) > 0.008)
        hint = 'Hold ' + key(4) + ' + turn    •    Release for turbo'
      else if (c.speed < 3 && r.clock > 6) hint = this.touch ? 'Stuck? Tap ↺ to recover' : key(16) + '  Recover'
    }
    this.put('hint', hint)
    if (r.clock - this.last > 0.045 || this.last === 0) {
      this.drawMap(r)
      this.last = r.clock
    }
  }
}
