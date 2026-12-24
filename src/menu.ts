import { tier } from './stunts'
import {
  cars,
  classes,
  descriptions,
  levels,
  modes,
  paint,
  paintNames,
  timeText,
  weaponHints,
  weapons,
  wrap,
} from './data'
import { icon, logo, symbols } from './icons'
import { bindings, Input, keyboard, keyName, padNames, padPreset } from './input'
import { mapCanvas } from './hud'
import { coarse, touchModes } from './touch'
import { Track } from './track'
import { tracks } from './themes'
import { newCup, recordKey, settle } from './progress'
import type { Save } from './save'
import type { Race } from './race'
import type { View } from './view'
import type { AudioEngine } from './audio'

const btn = (id: string, html: string, style = '', title = '') =>
  `<button data-action="${id}" class="${style}" ${title ? 'title="' + title + '" aria-label="' + title + '"' : ''}>${html}</button>`
const tool = (id: string, name: string, label: string) => btn(id, icon(name), 'tool', label)
const row = (id: string, label: string, value: string) =>
  btn(id, `<span>${label}</span><b>${icon('back')} ${value} ${icon('arrow')}</b>`, 'row')
const main = (id: string, label: string) => btn(id, `<span>${label}</span>${icon('double')}`, 'primary')
const on = (v: boolean) => (v ? 'On' : 'Off')
const back = btn('back', icon('back') + ' Back', 'back')
const money = (n: number) => icon('credit') + ' ' + n.toLocaleString() + ' CR'
const footer = `<footer><span><kbd>↑</kbd><kbd>↓</kbd> Navigate</span><span><kbd>←</kbd><kbd>→</kbd> Change</span><span><kbd>Enter</kbd> Select</span><span><kbd>Esc</kbd> Back</span></footer>`
const title = (s: string) => `<h2>${s}</h2>`
const section = (s: string) => `<div class="section">${s}</div>`
const credit = (s: Save) => `<div class="credits">${money(s.credits)}</div>`
const swatch = (value: number) =>
  `<i class="swatch" style="background:#${paint[value].toString(16).padStart(6, '0')}"></i> ${paintNames[value]}`

type Screen =
  | 'home'
  | 'setup'
  | 'settings'
  | 'garage'
  | 'guide'
  | 'controls'
  | 'pause'
  | 'results'
  | 'restartCup'
interface Hooks {
  save: () => void
  play: () => void
  resume: () => void
  quit: () => void
  finish: () => void
  pause: () => void
}
export function toast(message: string) {
  const el = document.getElementById('toast')!
  el.textContent = message
  el.animate([{ opacity: 1 }, { opacity: 1, offset: 0.78 }, { opacity: 0 }], {
    duration: 2450,
    fill: 'forwards',
  })
}
export class Menu {
  screen: Screen = 'home'
  private source: Screen = 'home'
  private previous: Screen = 'home'
  private garageId = 0
  private garageColor = 0
  private padTab = false
  private guideTab = false
  private entries: HTMLButtonElement[] = []
  private selected = ''
  private report = ''
  private fromPause = false
  private cachedTrack?: Track
  private lastPointer = ''
  constructor(
    private root: HTMLElement,
    private save: Save,
    private input: Input,
    private audio: AudioEngine,
    private view: View,
    private hooks: Hooks,
  ) {
    this.input.menu = (key) => this.navigate(key)
    root.addEventListener('pointerover', (e) => {
      const node = (e.target as Element).closest('button')
      if (!node || this.input.capture) return
      const id = node.dataset.action!
      if (id !== this.lastPointer && this.entries.includes(node)) this.focusButton(id, false)
      this.lastPointer = id
    })
    root.addEventListener('focusin', (e) => {
      const button = (e.target as Element).closest('button')
      if (button && this.entries.includes(button)) this.focusButton(button.dataset.action!, false)
    })
    root.addEventListener('click', (e) => {
      const node = (e.target as Element).closest('button')
      if (!node) return
      if (this.input.capture) {
        this.cancelCapture()
        return
      }
      const id = node.dataset.action!
      const arrow = node.querySelector('b svg:first-child')
      const onLeft = arrow && e.clientX > 0 && e.clientX <= arrow.getBoundingClientRect().right + 6
      this.activate(id, onLeft && node.classList.contains('row') ? -1 : 1)
    })
  }
  private focusButton(id: string, scroll = true) {
    let entry = this.entries.find((b) => b.dataset.action === id)
    if (!entry) entry = this.entries[0]
    if (!entry) return
    this.selected = entry.dataset.action!
    for (const b of this.entries) b.classList.toggle('chosen', b === entry)
    if (scroll) entry.scrollIntoView({ block: 'nearest' })
    if (this.screen === 'home' && this.selected.startsWith('mode')) {
      const caption = document.getElementById('caption')
      if (caption) caption.textContent = descriptions[Number(this.selected.slice(4))]
    }
  }
  private navigate(key: string) {
    if (key === 'Escape' || key === 'Backspace') this.activate('back')
    else if (key === 'Enter' || key === 'Space') this.activate(this.selected)
    else if (key === 'ArrowLeft' || key === 'ArrowRight') {
      const dir = key === 'ArrowLeft' ? -1 : 1
      const current = this.entries.find((b) => b.dataset.action === this.selected)
      if (current?.classList.contains('row')) this.activate(this.selected, dir)
      else if (this.screen === 'garage') this.activate('car', dir)
      else this.move(dir)
    } else this.move(key === 'ArrowUp' ? -1 : 1)
  }
  private move(dir: number) {
    if (!this.entries.length) return
    const i = this.entries.findIndex((b) => b.dataset.action === this.selected)
    this.audio.play('nav')
    this.focusButton(this.entries[wrap(i + dir, this.entries.length)].dataset.action!)
  }
  home() {
    this.fromPause = false
    this.view.garage(this.save.setup.car, this.save.setup.color)
    this.show('home')
  }
  pause() {
    this.fromPause = true
    this.show('pause')
  }
  results(r: Race) {
    const result = settle(r, this.save)
    this.hooks.save()
    const c = r.player,
      timed = r.setup.mode === 'Stunt Challenge',
      solo = r.racers.length === 1
    const cup = r.setup.mode === 'Championship'
    const heading = result.cupWon
      ? 'Cup champion'
      : cup && !this.save.cup
        ? 'Cup complete'
        : result.won
          ? 'Victory'
          : solo
            ? 'Session results'
            : 'Race results'
    const standings = result.standings
    const rows = (cup ? standings.map((p) => r.racers[p.id]) : r.order)
      .map(
        (driver, i) => `<div class="finishrow ${driver.id === 0 ? 'me' : ''}">
      <b>${i + 1}</b><span>${driver.name}</span><span>${cars[driver.model].name}</span><span>${cup ? standings[i].total + ' pts' : driver.done ? timeText(driver.finish) : 'Racing'}</span></div>`,
      )
      .join('')
    this.report = `<section class="result modal">
      ${section(r.track.theme.name + '  /  ' + r.setup.mode)}${title(heading)}
      <div class="summary"><div><small>${solo ? 'Score' : 'Finish'}</small><b>${solo ? c.score.toLocaleString() : r.rank + ' / ' + r.order.length}</b></div><div><small>Best lap</small><b>${timeText(r.best)}</b></div>
      <div><small>Earned</small><b class="lime">+${result.reward} CR</b></div></div>
      ${result.record ? section(timed ? 'New stunt record' : 'New best lap') : ''}
      ${
        solo
          ? `<div class="summary"><div><small>Tricks</small><b>${c.tricks}</b></div><div><small>Drifts</small><b>${c.slides}</b></div><div><small>Best boost</small><b>${c.topLevel ? tier(c.topLevel).name : '-'}</b></div><div><small>Badges</small><b>${r.coins} / 3</b></div></div>`
          : (cup ? section('Cup standings  /  Round ' + (r.setup.track + 1) + ' of 6') : '') + rows
      }
      <div class="resultactions">${cup ? (this.save.cup ? main('next', 'Next race') : '') : main('again', 'Race again')}${btn('quit', 'Main menu', 'secondary')}</div>
      </section>`
    this.fromPause = true
    this.show('results')
  }
  private show(screen: Screen, focus = '') {
    const old = this.screen
    this.screen = screen
    const s = this.save,
      a = s.setup,
      selected = modes.indexOf(a.mode)
    let html = '',
      initial = ''
    if (screen === 'home') {
      initial = 'mode' + selected
      html = `<div class="home">
      <div class="tools">${credit(s)}${tool('sound', s.sound ? 'volume' : 'mute', 'Sound')}${tool('controls', 'gamepad', 'Controls')}${tool('settings', 'settings', 'Settings')}${tool('full', 'full', 'Full screen')}</div>
      <div class="modes">${logo}<div class="list">${modes.map((m, i) => btn('mode' + i, icon(symbols[i]) + `<span>${m}</span>` + icon('double'), 'mode')).join('')}</div>
      <p id="caption"></p></div>
      <div class="vehicle"><div><small>${classes[cars[a.car].tier]}  /  ${cars[a.car].kind}</small><b>${cars[a.car].name}</b></div>${btn('garage', icon('garage') + ' Garage', 'secondary')}</div>
      <div class="homefoot">${btn('guide', icon('help') + ' Driving guide', 'link')}<span>${icon('trophy')} ${s.wins} wins</span><span>${icon('star')} ${s.badges.length} / 18 badges</span></div></div>`
    } else if (screen === 'setup') {
      initial = 'play'
      const cup = a.mode === 'Championship',
        c = cup ? s.cup : null
      const solo = selected === 2 || selected === 3 || selected === 5
      const idx = c ? c.round : cup ? 0 : a.track,
        rev = c ? c.reverse : a.reverse
      if (!this.cachedTrack || this.cachedTrack.index !== idx || this.cachedTrack.reverse !== rev)
        this.cachedTrack = new Track(idx, rev)
      const t = this.cachedTrack
      this.view.garage(c?.car ?? a.car, c?.color ?? a.color)
      const best = s.best[recordKey(idx, rev, selected === 2)]
      html = `<section class="panel">${back}${title(a.mode)}<p>${descriptions[selected]}</p>
      <div class="route"><canvas width="246" height="160"></canvas><div>${section(cup ? 'Round ' + (idx + 1) + ' / 6' : t.theme.terrain)}
      <h3>${t.theme.name}</h3><small>${(t.length / 1000).toFixed(2)} KM &nbsp; / &nbsp; ${t.ramps.length} RAMPS</small>
      ${best ? `<small class="lime">Best  ${selected === 2 ? best.toLocaleString() : timeText(best)}</small>` : ''}</div></div>
      ${
        c
          ? `<p>${cars[c.car].name}  /  ${levels[c.difficulty]}  /  ${c.points[0]} points</p>`
          : (cup ? '' : row('track', 'Circuit', String(idx + 1).padStart(2, '0') + ' / 06')) +
            row('reverse', 'Direction', rev ? 'Reverse' : 'Forward') +
            row('owned', 'Car', cars[a.car].name) +
            (solo || selected === 4 ? '' : row('difficulty', 'Difficulty', levels[a.difficulty])) +
            (selected === 2 || selected === 3 ? '' : row('weapons', 'Power-ups', on(a.weapons))) +
            (solo ? '' : row('catchup', 'Catch-up', on(a.catchup)))
      }
      ${main('play', c ? 'Continue cup' : solo ? 'Start session' : 'Start race')}
      ${c ? btn('restartCup', 'Start a new cup', 'link') : btn('garage', icon('garage') + ' Garage', 'link')}
      </section>`
    } else if (screen === 'garage') {
      initial = 'car'
      const i = this.garageId,
        car = cars[i],
        owned = s.owned.includes(i)
      this.view.garage(i, this.garageColor)
      const stats: [string, number][] = [
        ['Top speed', car.speed / 248],
        ['Acceleration', car.accel / 21],
        ['Handling', car.grip / 1.2],
        ['Air control', car.air / 1.36],
        ['Weight', car.mass / 1.55],
        ['Traction', car.traction / 1.35],
        ['Armor', car.armor / 1.43],
        ['Nitro', car.nitro / 1.28],
      ]
      html = `<section class="panel">${back}${title('Garage')}
        ${row('car', 'Car ' + String(i + 1).padStart(2, '0') + ' / 12', car.name)}${row('paint', 'Paint', swatch(this.garageColor))}
        <div class="stats">${section(classes[car.tier] + '   /   ' + car.kind + '   /   ' + car.speed + ' km/h')}
        ${stats.map(([label, value]) => `<div><span>${label}</span><em><i style="width:${value * 100}%"></i></em></div>`).join('')}</div>
        ${main('choose', owned ? 'Equip car' : 'Unlock  /  ' + car.cost.toLocaleString() + ' CR') + btn('rotate', 'Rotate car ' + icon('stunt'), 'link')}</section>
        <div class="tools">${credit(s)}</div>`
    } else if (screen === 'settings') {
      initial = 'sound'
      html = `<section class="panel">${back}${title('Settings')}
        ${
          row('sound', 'Sound', on(s.sound)) +
          row('level', 'Volume', s.level * 10 + '%') +
          row('tune', 'Music', s.tune ? s.tune * 10 + '%' : 'Off') +
          row('effects', 'Effects', s.effects ? s.effects * 10 + '%' : 'Off') +
          row('camera', 'Chase camera', ['Classic', 'Wide', 'Close'][s.camera]) +
          row('quality', 'Graphics', ['Low', 'Balanced', 'High'][s.quality]) +
          row('reduced', 'Reduced motion', on(s.reduced)) +
          row('touch', 'Touch controls', touchModes[s.touch])
        }${btn('controls', icon('gamepad') + ' Controls', 'secondary')}
        ${btn('full', icon('full') + ' Full screen', 'link')}</section>`
    } else if (screen === 'guide' || screen === 'controls') {
      initial = 'tab'
      const controls = screen === 'controls',
        pad = this.padTab
      const lessons = [
        ...(document.body.classList.contains('touch')
          ? [
              [
                'Touch controls',
                'Steer with your left thumb and hold Gas with your right. Drift keeps the gas on while you turn. In the air, hold Trick and push the stick to flip or roll, or hold a Spin button. Tap a power-up to use it.',
              ],
            ]
          : []),
        [
          'Drift through a turn',
          'Above 36 km/h, hold throttle and Drift while turning. Adjust the slide with steering. Sparks go blue, orange, purple, gold, then fire, and keep climbing while you slide. Release Drift for instant turbo. Wall hits cancel the charge.',
        ],
        [
          'Launch and rotate',
          'Hit the green chevrons with speed. Hold the stunt modifier in the air. Use up or down to flip, left or right to roll, and diagonals for corkscrews. Use spin for a flat 360.',
        ],
        [
          'Stick the landing',
          'Release the modifier early to level the car. Aim for all four wheels. Mixed and varied rotations earn higher boosts and surprise bonuses; repeats earn less. Link drifts and tricks to build a chain. A crash ends it.',
        ],
        [
          'Race the pack',
          'Drive through a question mark to fill an empty slot. Hold rear view when firing a seeker, vortex or ground breaker to send it behind you.',
        ],
        [
          'Explore and unlock',
          'Smash wood gates on inside routes to find hidden badges. Earn credits at the finish and spend them in the garage. End a Free Ride from pause to bank rewards.',
        ],
      ]
      html = `<section class="modal guide">${back}${title(controls ? 'Controls' : 'Driving guide')}
      ${
        controls
          ? row('touch', 'Touch controls', touchModes[s.touch]) +
            row('tab', 'Button list', pad ? 'Gamepad' : 'Keyboard') +
            (pad
              ? row('preset', 'Layout', s.preset === 2 ? 'Custom' : s.preset ? 'Modern' : 'Classic') +
                `<p>${this.input.padId ? 'Gamepad connected' : 'Connect a controller and press a button.'} Left stick steers and flips. Right stick spins.</p>`
              : '<p>Select an action, then press a new key. Esc cancels.</p>') +
            `<div class="keygrid">${bindings.map((b, i) => btn('bind' + i, b[0] + '<kbd>' + (pad ? padNames[s.pad[i]] || 'R stick' : keyName(s.keys[i])) + '</kbd>', 'binding')).join('')}</div>` +
            btn('resetKeys', 'Restore defaults', 'link')
          : row('tab', 'Topics', this.guideTab ? 'Power-ups' : 'Driving') +
            `<div class="lessons">${(this.guideTab ? weapons.map((w, i) => [w, weaponHints[i]]) : lessons).map(([a, b]) => `<div><h3>${a}</h3><p>${b}</p></div>`).join('')}</div>` +
            btn('controls', icon('gamepad') + ' Controls', 'secondary')
      }
      </section>`
    } else if (screen === 'pause') {
      html = `<section class="modal compact">${title('Paused')}${main('resume', 'Resume')}
      ${a.mode === 'Free Ride' ? btn('finish', 'End Free Ride', 'secondary') : ''}
      ${btn('again', 'Restart', 'secondary') + btn('settings', 'Settings', 'secondary') + btn('guide', 'Driving guide', 'secondary') + btn('quit', 'Main menu', 'secondary')}</section>`
    } else if (screen === 'restartCup') {
      html = `<section class="modal compact">${title('New cup?')}<p>This replaces your current six-race championship progress.</p>${main('back', 'Keep progress') + btn('confirmCup', 'Start over', 'secondary')}</section>`
    } else html = this.report
    const modal =
      screen === 'pause' ||
      screen === 'results' ||
      screen === 'guide' ||
      screen === 'controls' ||
      screen === 'restartCup'
    const scroll = old === screen ? this.root.querySelector('section')?.scrollTop : 0
    this.root.innerHTML = `<div class="layer ${modal ? 'overlay' : ''} ${this.fromPause ? 'inrace' : ''}">${html}${screen === 'home' || modal ? '' : footer}</div>`
    if (screen === 'setup') mapCanvas(this.root.querySelector('canvas')!, this.cachedTrack!)()
    this.entries = [...this.root.querySelectorAll<HTMLButtonElement>('button')]
    if (screen === 'home')
      this.entries.sort(
        (a, b) => Number(b.dataset.action!.startsWith('mode')) - Number(a.dataset.action!.startsWith('mode')),
      )
    if (scroll) this.root.querySelector('section')!.scrollTop = scroll
    this.focusButton(focus || initial)
  }
  private async fullScreen() {
    try {
      if (document.fullscreenElement) return await document.exitFullscreen()
      await document.documentElement.requestFullscreen()
    } catch {
      // iPhones have no full screen for web pages.
      toast(coarse() ? 'Full screen is not available in this browser' : 'Use F11 to enter full screen')
      return
    }
    // Only some phones allow this. The rotate prompt covers the rest.
    const turn = screen.orientation as ScreenOrientation & { lock?: (to: string) => Promise<void> }
    if (coarse()) await turn.lock?.('landscape').catch(() => {})
  }
  private cancelCapture() {
    this.input.capture = null
    document.getElementById('listening')?.remove()
  }
  private bind(index: number) {
    this.root.insertAdjacentHTML(
      'beforeend',
      `<div id="listening">${title(bindings[index][0])}<p>Press a ${this.padTab ? 'controller button' : 'key'} · Esc to cancel</p></div>`,
    )
    this.input.capture = (code) => {
      if (code === 'Escape') {
        this.cancelCapture()
        return
      }
      if (this.padTab !== (typeof code === 'number')) return
      const map = this.padTab ? this.save.pad : this.save.keys
      const conflict = map.findIndex(
        (v, i) =>
          v === code &&
          i !== index &&
          !(i >= 2 && i <= 3 && index >= 6 && index <= 11) &&
          !(index >= 2 && index <= 3 && i >= 6 && i <= 11),
      )
      if (conflict >= 0) {
        toast('Already assigned to ' + bindings[conflict][0])
        return
      }
      if (typeof code === 'number') {
        this.save.pad[index] = code
        this.save.preset = 2
      } else {
        if (!/^[a-z0-9]{1,32}$/i.test(code)) return
        this.save.keys[index] = code
      }
      this.cancelCapture()
      this.hooks.save()
      this.show('controls', 'bind' + index)
    }
  }
  private activate(id: string, dir = 1) {
    const s = this.save,
      a = s.setup,
      sc = this.screen
    const cycle = (i: number, len: number) => wrap(i + dir, len)
    this.audio.play(id === 'play' ? 'start' : 'select')
    if (id.startsWith('mode')) {
      a.mode = modes[Number(id.slice(4))]
      this.show('setup')
      return
    }
    if (id.startsWith('bind')) {
      this.bind(Number(id.slice(4)))
      return
    }
    switch (id) {
      case 'back':
        if (sc === 'pause') this.hooks.resume()
        else if (sc === 'results') this.hooks.quit()
        else if (sc === 'restartCup') this.show('setup')
        else if (sc === 'controls') this.show(this.previous)
        else if (sc === 'guide' || sc === 'settings') this.show(this.fromPause ? 'pause' : 'home')
        else if (sc === 'garage') {
          this.view.garage(a.car, a.color)
          this.show(this.source)
        } else if (sc === 'setup') this.home()
        return
      case 'full':
        void this.fullScreen()
        return
      case 'settings':
        this.show('settings')
        return
      case 'guide':
        this.show('guide')
        return
      case 'controls':
        this.previous = sc
        this.show('controls')
        return
      case 'garage':
        this.source = sc
        this.garageId = a.car
        this.garageColor = a.color
        this.show('garage')
        return
      case 'restartCup':
        this.show('restartCup')
        return
      case 'confirmCup':
        s.cup = null
        this.hooks.save()
        this.show('setup')
        return
      case 'play':
      case 'next':
      case 'again':
        if (a.mode === 'Championship') {
          const c = (s.cup ??= newCup(s))
          Object.assign(a, {
            car: c.car,
            color: c.color,
            track: c.round,
            reverse: c.reverse,
            difficulty: c.difficulty,
            catchup: c.catchup,
            weapons: c.weapons,
          })
        }
        this.hooks.save()
        this.hooks.play()
        return
      case 'pause':
        this.hooks.pause()
        return
      case 'resume':
        this.hooks.resume()
        return
      case 'quit':
        this.hooks.quit()
        return
      case 'finish':
        this.hooks.finish()
        return
      case 'rotate':
        this.view.rotate(Math.PI * 0.33)
        return
      case 'car':
        this.garageId = cycle(this.garageId, cars.length)
        this.garageColor = cars[this.garageId].color
        break
      case 'paint':
        this.garageColor = cycle(this.garageColor, paint.length)
        break
      case 'choose': {
        const car = cars[this.garageId]
        if (!s.owned.includes(this.garageId)) {
          if (s.credits < car.cost) {
            toast((car.cost - s.credits).toLocaleString() + ' more credits needed')
            return
          }
          s.credits -= car.cost
          s.owned.push(this.garageId)
        }
        a.car = this.garageId
        a.color = this.garageColor
        this.hooks.save()
        this.show(this.source)
        toast(car.name + ' equipped')
        return
      }
      case 'owned':
        a.car = s.owned[cycle(s.owned.indexOf(a.car), s.owned.length)]
        a.color = cars[a.car].color
        break
      case 'difficulty':
        a.difficulty = cycle(a.difficulty, 4)
        break
      case 'track':
        a.track = cycle(a.track, tracks.length)
        break
      case 'weapons':
      case 'catchup':
      case 'reverse':
        a[id] = !a[id]
        break
      case 'reduced':
        s.reduced = !s.reduced
        this.view.setMotion(s.reduced)
        break
      case 'sound':
        s.sound = !s.sound
        if (s.sound) this.audio.unlock()
        this.audio.volume()
        break
      case 'level':
      case 'tune':
      case 'effects':
        s[id] = cycle(s[id], 11)
        this.audio.volume()
        break
      case 'touch':
        s.touch = cycle(s.touch, 3)
        break
      case 'camera':
        s.camera = cycle(s.camera, 3)
        break
      case 'quality':
        s.quality = cycle(s.quality, 3)
        this.view.resize(s.quality)
        break
      case 'tab':
        if (sc === 'controls') this.padTab = !this.padTab
        else this.guideTab = !this.guideTab
        break
      case 'preset':
        s.preset = s.preset === 0 ? 1 : 0
        s.pad = padPreset(s.preset)
        break
      case 'resetKeys':
        s.keys = keyboard()
        s.pad = padPreset(0)
        s.preset = 0
        break
    }
    this.hooks.save()
    this.show(sc, id)
  }
}
