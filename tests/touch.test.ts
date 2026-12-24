import { beforeEach, expect, it, vi } from 'vitest'
import { fresh, restore } from '../src/save'
import { Touch } from '../src/touch'

let phone = false
beforeEach(() => {
  phone = false
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: phone && query === '(pointer: coarse)' }))
})

it('holds several buttons at once and releases each finger separately', () => {
  const t = new Touch()
  t.hold(1, 'gas')
  t.hold(2, 'rear')
  expect(t.controls()).toMatchObject({ throttle: 1, rear: true, drift: false })
  t.release(1)
  expect(t.controls()).toMatchObject({ throttle: 0, rear: true })
  t.clear()
  expect(t.controls()).toMatchObject({ rear: false, steer: 0 })
})
it('keeps the gas on for a turning drift, but not for a straight handbrake or while braking', () => {
  const t = new Touch()
  t.hold(1, 'drift')
  expect(t.controls()).toMatchObject({ throttle: 0, drift: true })
  t.x = 0.8
  expect(t.controls().throttle).toBe(1)
  t.hold(2, 'brake')
  expect(t.controls()).toMatchObject({ throttle: 0, brake: 1 })
})
it('uses the stick for tricks only while Trick is held, and spins from one button', () => {
  const t = new Touch()
  t.x = 0.2
  t.y = 1
  expect(t.controls()).toMatchObject({ stunt: false, pitch: 0, roll: 0 })
  t.hold(1, 'trick')
  // Slight sideways drift of the thumb still gives a clean backflip.
  expect(t.controls()).toMatchObject({ stunt: true, pitch: -1 })
  expect(t.controls().roll).toBeCloseTo(0)
  t.clear()
  t.hold(1, 'spinLeft')
  expect(t.controls()).toMatchObject({ stunt: true, yaw: -1 })
})
it('starts phones on low graphics, keeps old saves on automatic and rejects bad values', () => {
  expect(fresh()).toMatchObject({ quality: 1, touch: 0 })
  expect(restore({ ...fresh(), touch: 2 }).touch).toBe(2)
  expect(restore({ ...fresh(), touch: 7 }).touch).toBe(0)
  phone = true
  expect(fresh().quality).toBe(0)
  expect(restore({ ...fresh(), quality: 2 }).quality).toBe(2)
})
