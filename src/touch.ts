import { clamp, neutral, type Controls } from './data'
import { icon } from './icons'

export type Hold = 'gas' | 'brake' | 'drift' | 'trick' | 'spinLeft' | 'spinRight' | 'rear'
export const touchModes = ['Auto', 'On', 'Off']
/** Labels for the actions the HUD mentions, indexed like `bindings`. */
export const touchNames: Record<number, string> = { 0: 'Gas', 4: 'Drift', 5: 'Trick', 7: 'stick down', 16: 'Recover' }
/** Phones and tablets, but not touch-screen laptops. Some phones report a stylus or mouse as the main pointer. */
export const coarse = () =>
  matchMedia('(pointer: coarse)').matches ||
  (navigator.maxTouchPoints > 1 && /Android|iPhone|iPad|Mobile|Macintosh/.test(navigator.userAgent))

/** Drops small thumb wobble, then rescales so the rest of the travel still reaches 1. */
const past = (v: number, dead: number) => Math.sign(v) * clamp((Math.abs(v) - dead) / (1 - dead))

/** What the fingers are doing. Knows nothing about the page, so it can be tested alone. */
export class Touch {
  x = 0
  y = 0
  private fingers = new Map<number, Hold>()
  hold(finger: number, name: Hold) {
    this.fingers.set(finger, name)
  }
  release(finger: number) {
    this.fingers.delete(finger)
  }
  holding(name: Hold) {
    return [...this.fingers.values()].includes(name)
  }
  clear() {
    this.fingers.clear()
    this.x = this.y = 0
  }
  controls(): Controls {
    const yaw = Number(this.holding('spinRight')) - Number(this.holding('spinLeft'))
    const steer = past(this.x, 0.1)
    const drift = this.holding('drift')
    const brake = this.holding('brake')
    return {
      ...neutral(),
      steer,
      // One thumb covers the right side, so holding Drift through a turn keeps the gas on.
      throttle: Number(this.holding('gas') || (drift && !brake && Math.abs(steer) > 0.15)),
      brake: Number(brake),
      drift,
      stunt: this.holding('trick') || yaw !== 0,
      // The wider dead zone keeps a straight pull from turning into a corkscrew.
      pitch: this.holding('trick') ? -past(this.y, 0.32) : 0,
      roll: this.holding('trick') ? past(this.x, 0.32) : 0,
      yaw,
      rear: this.holding('rear'),
    }
  }
}

const pad = (name: Hold, label: string) => `<div class="pad ${name}" data-hold="${name}"><span>${label}</span></div>`
const quick = (action: number, name: string, label: string) =>
  `<div class="pad quick" data-tap="${action}" role="button" aria-label="${label}">${icon(name)}</div>`
export const touchMarkup = `<div class="stickzone" data-stick><div class="stick"><i></i></div></div>
  <div class="pads">${pad('gas', 'Gas')}${pad('drift', 'Drift')}${pad('brake', 'Brake')}${pad('trick', 'Trick')}${pad('spinLeft', 'Spin ←')}${pad('spinRight', 'Spin →')}</div>
  <div class="quicks">${quick(16, 'recover', 'Recover car')}${quick(15, 'camera', 'Change view')}<div class="pad quick" data-hold="rear" role="button" aria-label="Look behind">${icon('rear')}</div></div>`

/** Connects the on-screen controls, which the HUD rebuilds each time a race starts or resumes. */
export function bindTouch(root: HTMLElement, touch: Touch, tap: (action: number) => void) {
  let stick: { finger: number; x: number; y: number; reach: number; base: HTMLElement } | undefined
  const lit = new Map<number, Element>()
  const light = (finger: number, el?: Element) => {
    const old = lit.get(finger)
    lit.delete(finger)
    if (old && ![...lit.values()].includes(old)) old.classList.remove('down')
    if (!el) return
    lit.set(finger, el)
    el.classList.add('down')
  }
  const steer = (e: PointerEvent) => {
    if (!stick) return
    const dx = (e.clientX - stick.x) / stick.reach,
      dy = (e.clientY - stick.y) / stick.reach
    const over = Math.max(1, Math.hypot(dx, dy))
    touch.x = dx / over
    touch.y = dy / over
    const knob = stick.base.firstElementChild as HTMLElement
    knob.style.transform = `translate(${touch.x * stick.reach}px, ${touch.y * stick.reach}px)`
  }
  root.addEventListener('pointerdown', (e) => {
    const at = e.target as Element
    const button = at.closest<HTMLElement>('[data-tap]')
    if (button) {
      tap(Number(button.dataset.tap))
      if (button.isConnected) light(e.pointerId, button)
      return
    }
    const held = at.closest<HTMLElement>('[data-hold]')
    if (held) {
      touch.hold(e.pointerId, held.dataset.hold as Hold)
      light(e.pointerId, held)
      return
    }
    const zone = at.closest<HTMLElement>('[data-stick]')
    // A stick whose HUD has been replaced no longer belongs to a finger.
    if (!zone || stick?.base.isConnected) return
    const base = zone.firstElementChild as HTMLElement
    const box = zone.getBoundingClientRect()
    // Centre the stick under the thumb, wherever it lands.
    base.style.left = e.clientX - box.left + 'px'
    base.style.top = e.clientY - box.top + 'px'
    base.classList.add('down')
    stick = { finger: e.pointerId, x: e.clientX, y: e.clientY, reach: base.offsetWidth * 0.36, base }
    steer(e)
  })
  window.addEventListener('pointermove', (e) => {
    if (e.pointerId === stick?.finger && stick.base.isConnected) return steer(e)
    const from = lit.get(e.pointerId)
    if (!from?.isConnected || !from.matches('.pads [data-hold]')) return
    // Sliding a thumb onto a neighbouring button switches to it. Sliding off keeps the last one.
    const next = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('.pads [data-hold]')
    if (!next || next === from) return
    touch.hold(e.pointerId, next.dataset.hold as Hold)
    light(e.pointerId, next)
  })
  const lift = (e: PointerEvent) => {
    touch.release(e.pointerId)
    light(e.pointerId)
    if (e.pointerId !== stick?.finger) return
    const { base } = stick
    stick = undefined
    touch.x = touch.y = 0
    base.classList.remove('down')
    base.removeAttribute('style')
    base.firstElementChild!.removeAttribute('style')
  }
  window.addEventListener('pointerup', lift)
  window.addEventListener('pointercancel', lift)
  root.addEventListener('contextmenu', (e) => {
    if ((e.target as Element).closest('.hud')) e.preventDefault()
  })
}
