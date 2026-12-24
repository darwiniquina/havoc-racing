import { clamp, neutral } from './data'
import { Touch } from './touch'

export const bindings = [
  ['Accelerate', 'KeyW', 0, 7],
  ['Brake / reverse', 'KeyS', 2, 6],
  ['Steer left', 'KeyA', 14, 14],
  ['Steer right', 'KeyD', 15, 15],
  ['Drift / handbrake', 'Space', 1, 0],
  ['Stunt modifier', 'ShiftLeft', 7, 5],
  ['Front flip', 'ArrowUp', 12, 12],
  ['Backflip', 'ArrowDown', 13, 13],
  ['Roll left', 'ArrowLeft', 14, 14],
  ['Roll right', 'ArrowRight', 15, 15],
  ['Spin left', 'KeyA', -1, -1],
  ['Spin right', 'KeyD', -1, -1],
  ['Use item 1', 'KeyQ', 4, 4],
  ['Use item 2', 'KeyE', 6, 2],
  ['Look behind', 'KeyR', 5, 3],
  ['Change view', 'KeyC', 3, 10],
  ['Recover car', 'KeyF', 11, 11],
  ['Horn', 'KeyH', 10, 1],
  ['Pause', 'Escape', 9, 9],
] as const
export const padNames = [
  '✕ / A',
  '○ / B',
  '□ / X',
  '△ / Y',
  'L1',
  'R1',
  'L2',
  'R2',
  'Select',
  'Start',
  'L3',
  'R3',
  'Up',
  'Down',
  'Left',
  'Right',
  'Home',
]
export function keyName(code: string) {
  return code
    .replace(/^Key|^Digit/, '')
    .replace('ShiftLeft', 'L Shift')
    .replace('ShiftRight', 'R Shift')
    .replace('Arrow', '')
    .replace('Escape', 'Esc')
}
export const keyboard = (): string[] => bindings.map((b) => b[1])
export const padPreset = (i: number): number[] => bindings.map((b) => b[i === 0 ? 2 : 3])
export interface Mapping {
  keys: string[]
  pad: number[]
}
export class Input {
  private held = new Set<string>()
  private prior: boolean[] = []
  private pending = new Set<number>()
  private state = neutral()
  padId = ''
  /** A button has been pressed. Some phones list a gamepad that does not exist. */
  padUsed = false
  readonly touch = new Touch()
  menu: (key: string) => void = () => {}
  playing = () => false
  capture: ((key: string | number) => void) | null = null
  onAction: (i: number) => void = () => {}
  constructor(private map: Mapping) {
    window.addEventListener('keydown', (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.code === 'F11' || e.code === 'F5' || e.code === 'Tab')
        return
      if (this.capture) {
        e.preventDefault()
        if (!e.repeat) this.capture(e.code)
        return
      }
      if (!this.playing()) {
        if (
          [
            'ArrowUp',
            'ArrowDown',
            'ArrowRight',
            'ArrowLeft',
            'Enter',
            'Space',
            'Escape',
            'Backspace',
          ].includes(e.code)
        ) {
          e.preventDefault()
          if (!e.repeat || e.code.startsWith('Arrow')) this.menu(e.code)
        }
        return
      }
      if (this.map.keys.includes(e.code) || e.code === 'Escape') {
        e.preventDefault()
        this.held.add(e.code)
        if (!e.repeat) {
          this.map.keys.forEach((key, i) => {
            if (key === e.code) this.press(i)
          })
          if (e.code === 'Escape' && this.map.keys[18] !== 'Escape') this.press(18)
        }
      }
    })
    window.addEventListener('keyup', (e) => this.held.delete(e.code))
    window.addEventListener('blur', () => this.clear())
  }
  press(i: number) {
    if ([12, 13, 16].includes(i)) this.pending.add(i)
    if ([15, 17, 18].includes(i)) this.onAction(i)
  }
  clear() {
    this.pending.clear()
    this.held.clear()
    this.touch.clear()
    this.state = neutral()
  }
  poll() {
    const gamepad = navigator.getGamepads?.()?.find((p) => p?.connected)
    this.padId = gamepad?.id ?? ''
    const axis = (i: number) => {
      const a = gamepad?.axes[i] ?? 0
      return Math.sign(a) * clamp((Math.abs(a) - 0.16) / 0.84)
    }
    const now = gamepad?.buttons.map((b) => b.pressed) ?? []
    if (!gamepad) this.padUsed = false
    else if (now.some((down, i) => down && !this.prior[i])) this.padUsed = true
    const x = axis(0),
      y = axis(1)
    const virtual = [y < -0.6, y > 0.6, x < -0.6, x > 0.6]
    const prev = this.prior
    this.prior = now.slice()
    for (let i = 0; i < 4; i++) this.prior[24 + i] = virtual[i]
    const wasPlaying = this.playing(),
      capture = this.capture
    for (let i = 0; i < now.length; i++)
      if (now[i] && !prev[i]) {
        if (capture) {
          capture(i)
          return
        }
        if (wasPlaying)
          this.map.pad.forEach((v, j) => {
            if (i === v) this.press(j)
          })
        else {
          const key: Record<number, string> = {
            0: 'Enter',
            1: 'Escape',
            9: 'Enter',
            12: 'ArrowUp',
            13: 'ArrowDown',
            14: 'ArrowLeft',
            15: 'ArrowRight',
          }
          if (key[i]) this.menu(key[i])
        }
      }
    if (!wasPlaying && !capture) {
      virtual.forEach((v, i) => {
        if (v && !prev[24 + i]) this.menu(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'][i])
      })
    }
    const value = (i: number) =>
      this.held.has(this.map.keys[i]) ? 1 : (gamepad?.buttons[this.map.pad[i]]?.value ?? 0)
    const combined = (a: number, b: number) => (Math.abs(a) > Math.abs(b) ? a : b)
    const t = this.touch.controls()
    this.state = {
      throttle: Math.max(value(0), t.throttle),
      brake: Math.max(value(1), t.brake),
      steer: combined(combined(x, value(3) - value(2)), t.steer),
      drift: value(4) > 0.28 || t.drift,
      stunt: value(5) > 0.28 || t.stunt,
      pitch: combined(combined(-y, value(6) - value(7)), t.pitch),
      roll: combined(combined(x, value(9) - value(8)), t.roll),
      yaw: combined(combined(axis(2), value(11) - value(10)), t.yaw),
      rear: value(14) > 0.25 || t.rear,
      fire: -1,
      reset: false,
    }
  }
  peek() {
    return this.state
  }
  take() {
    const u = { ...this.state }
    if (this.pending.delete(12)) u.fire = 0
    else if (this.pending.delete(13)) u.fire = 1
    u.reset = this.pending.delete(16)
    return u
  }
}
