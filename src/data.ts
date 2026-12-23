export const TAU = Math.PI * 2
export const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const wrap = (x: number, n: number) => ((x % n) + n) % n
export const delta = (x: number, n = TAU) => wrap(x + n * 0.5, n) - n * 0.5
export function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export function timeText(t: number) {
  if (!isFinite(t) || t < 0) return '—:——.——'
  return (
    Math.floor(t / 60) +
    ':' +
    (t % 60 | 0).toString().padStart(2, '0') +
    '.' +
    (Math.floor(t * 100) % 100).toString().padStart(2, '0')
  )
}
export const modes = [
  'Quick Race',
  'Championship',
  'Stunt Challenge',
  'Time Trial',
  'Showdown',
  'Free Ride',
] as const
export type Mode = (typeof modes)[number]
export const descriptions = [
  'Three laps. Eight drivers. First across the line wins.',
  'Six circuits. Score points each race to win the cup.',
  'Bank as many trick points as you can in 2 minutes.',
  'Set your fastest lap on a clear track.',
  'Take on a single expert rival in a two-lap duel.',
  'Explore shortcuts and practice tricks without a timer.',
]
export const levels = ['Easy', 'Normal', 'Hard', 'Expert']
export const classes = ['Street', 'Sport', 'Extreme']
export const personalities = ['Rook', 'Jett', 'Vega', 'Nova', 'Axel', 'Lynx', 'Dash']
export const styles = [
  'Aggressive',
  'Technical',
  'Daredevil',
  'Defensive',
  'Opportunist',
  'Balanced',
  'Daredevil',
]
export const weapons = [
  'Overdrive',
  'Shockwave',
  'Seeker',
  'Oil slick',
  'EMP',
  'Vortex',
  'Shield',
  'Ground breaker',
  'Mine',
  'Ram',
]
export const weaponHints = [
  'Burst of speed for three seconds',
  'Shove nearby cars aside',
  'Hunt a rival in range',
  'Leave a slippery patch',
  'Disrupt nearby engines',
  'Launch rivals into the air',
  'Block attacks for six seconds',
  'Send a tremor along the road',
  'Drop an explosive trap',
  'Smash through the pack',
]
export const paint = [
  0xff4d17, 0x00ccd0, 0xffc719, 0x9160ff, 0xe3ecf3, 0xeb204c, 0x92ed24, 0x2988ff, 0x343848, 0xff60a2,
]
export const paintNames = [
  'Inferno',
  'Lagoon',
  'Volt',
  'Ultraviolet',
  'Glacier',
  'Cherry',
  'Acid',
  'Cobalt',
  'Graphite',
  'Bubblegum',
]
export interface CarSpec {
  name: string
  kind: string
  color: number
  tier: number
  cost: number
  speed: number
  accel: number
  grip: number
  mass: number
  air: number
  nitro: number
  traction: number
  armor: number
}
function car(
  name: string,
  kind: string,
  color: number,
  tier: number,
  cost: number,
  speed: number,
  accel: number,
  grip: number,
  mass: number,
  air: number,
  nitro: number,
  traction: number,
  armor: number,
): CarSpec {
  return { name, kind, color, tier, cost, speed, accel, grip, mass, air, nitro, traction, armor }
}
export const cars = [
  car('Outlaw', 'Muscle', 0, 0, 0, 208, 16, 1, 1.1, 1, 1, 1, 1.1),
  car('Kestrel', 'Rally', 1, 0, 0, 197, 18, 1.13, 0.9, 1.1, 0.95, 1.17, 0.96),
  car('Longhorn', 'Pickup', 2, 0, 0, 202, 15, 0.97, 1.42, 0.88, 1, 1.1, 1.32),
  car('Static', 'Coupe', 3, 0, 600, 205, 17, 1.08, 0.96, 1.13, 1, 0.98, 1),
  car('Saber', 'GT', 4, 1, 950, 218, 17, 1.1, 1, 1.07, 1.08, 1, 1),
  car('Redline', 'Muscle', 5, 1, 1150, 224, 17, 1, 1.17, 1, 1.1, 1.02, 1.2),
  car('Kickflip', 'Stunt', 6, 1, 1350, 208, 19, 1.12, 0.83, 1.32, 1.12, 1.14, 0.9),
  car('Summit', 'Off-road', 7, 1, 1500, 214, 16, 1.04, 1.48, 0.98, 1.1, 1.3, 1.4),
  car('Specter', 'Supercar', 8, 2, 1900, 237, 18, 1.09, 1.02, 1.09, 1.2, 1, 1),
  car('Comet', 'Prototype', 9, 2, 2150, 231, 20, 1.15, 0.89, 1.24, 1.16, 1.06, 0.92),
  car('Avalanche', 'Sport truck', 4, 2, 2400, 229, 18, 1.05, 1.4, 1.04, 1.18, 1.22, 1.35),
  car('Afterburn', 'Hypercar', 2, 2, 2800, 242, 19, 1.12, 0.98, 1.17, 1.23, 1.11, 1.08),
]
export const points = [12, 9, 7, 5, 4, 3, 2, 1]
export interface Setup {
  mode: Mode
  track: number
  reverse: boolean
  car: number
  color: number
  difficulty: number
  weapons: boolean
  catchup: boolean
}
export interface Controls {
  steer: number
  throttle: number
  brake: number
  drift: boolean
  stunt: boolean
  pitch: number
  roll: number
  yaw: number
  rear: boolean
  fire: number
  reset: boolean
}
export const neutral = (): Controls => ({
  steer: 0,
  throttle: 0,
  brake: 0,
  drift: false,
  stunt: false,
  pitch: 0,
  roll: 0,
  yaw: 0,
  rear: false,
  fire: -1,
  reset: false,
})
