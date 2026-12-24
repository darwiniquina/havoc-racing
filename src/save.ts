import { cars, levels, modes, paint, type Setup } from './data'
import { keyboard, padPreset } from './input'
import { coarse } from './touch'

export interface Cup {
  round: number
  points: number[]
  car: number
  color: number
  reverse: boolean
  difficulty: number
  weapons: boolean
  catchup: boolean
}
export interface Save {
  setup: Setup
  credits: number
  owned: number[]
  keys: string[]
  pad: number[]
  preset: number
  best: Record<string, number>
  cup: Cup | null
  wins: number
  badges: string[]
  sound: boolean
  level: number
  tune: number
  effects: number
  quality: number
  reduced: boolean
  camera: number
  /** On-screen controls: automatic, always on or always off. */
  touch: number
}
export function fresh(): Save {
  return {
    setup: {
      mode: 'Quick Race',
      track: 0,
      car: 0,
      color: 0,
      difficulty: 1,
      reverse: false,
      catchup: true,
      weapons: true,
    },
    credits: 0,
    owned: [0, 1, 2],
    keys: keyboard(),
    pad: padPreset(0),
    preset: 0,
    best: {},
    cup: null,
    wins: 0,
    badges: [],
    sound: true,
    level: 6,
    tune: 7,
    effects: 7,
    quality: coarse() ? 0 : 1,
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
    camera: 0,
    touch: 0,
  }
}
const valid = (i: number, n: number) => Number.isInteger(i) && i >= 0 && i < n
const amount = (i: number) => Number.isFinite(i) && i >= 0
export function restore(s: Save): Save {
  const d = fresh()
  if (!s || !s.setup) return d
  for (const key of ['sound', 'reduced'] as const) if (typeof s[key] === 'boolean') d[key] = s[key]
  for (const key of ['credits', 'wins'] as const)
    if (Number.isSafeInteger(s[key]) && s[key] >= 0) d[key] = s[key]
  for (const key of ['quality', 'camera', 'preset', 'touch'] as const) if (valid(s[key], 3)) d[key] = s[key]
  for (const key of ['level', 'tune', 'effects'] as const) if (valid(s[key], 11)) d[key] = s[key]
  // Saves from before the music slider only had an on/off switch.
  if ((s as { music?: boolean }).music === false && s.tune === undefined) d.tune = 0
  if (Array.isArray(s.owned))
    d.owned = [...new Set([...d.owned, ...s.owned.filter((v) => valid(v, cars.length))])]
  if (Array.isArray(s.badges))
    d.badges = s.badges.filter((v) => typeof v === 'string' && /^[0-5]-[0-2]$/.test(v))
  if (
    Array.isArray(s.keys) &&
    s.keys.length === d.keys.length &&
    s.keys.every((k) => typeof k === 'string' && /^[a-z0-9]{1,32}$/i.test(k))
  )
    d.keys = s.keys
  if (Array.isArray(s.pad) && s.pad.length === d.pad.length && s.pad.every((v) => v === -1 || valid(v, 32)))
    d.pad = s.pad
  if (s.best)
    for (const [k, v] of Object.entries(s.best)) if (/^[a-z0-9-]+$/i.test(k) && amount(v)) d.best[k] = v
  const a = s.setup
  if (modes.includes(a.mode)) d.setup.mode = a.mode
  if (d.owned.includes(a.car)) d.setup.car = a.car
  if (valid(a.track, 6)) d.setup.track = a.track
  if (valid(a.color, paint.length)) d.setup.color = a.color
  if (valid(a.difficulty, levels.length)) d.setup.difficulty = a.difficulty
  for (const k of ['reverse', 'catchup', 'weapons'] as const) if (typeof a[k] === 'boolean') d.setup[k] = a[k]
  const c = s.cup
  if (
    c &&
    valid(c.round, 6) &&
    d.owned.includes(c.car) &&
    valid(c.color, paint.length) &&
    valid(c.difficulty, 4) &&
    [c.reverse, c.weapons, c.catchup].every((x) => typeof x === 'boolean') &&
    Array.isArray(c.points) &&
    c.points.length === 8 &&
    c.points.every(amount)
  )
    d.cup = c
  return d
}
const key = 'havoc-v2'
export class Storage {
  private db?: IDBDatabase
  temporary = false
  async load() {
    try {
      this.db = await new Promise<IDBDatabase>((resolve, reject) => {
        const r = indexedDB.open('havoc-racing', 1)
        r.onupgradeneeded = () => r.result.createObjectStore('game')
        r.onsuccess = () => resolve(r.result)
        r.onerror = r.onblocked = () => reject()
      })
      const read=(slot:string)=>new Promise<Save | undefined>((resolve,reject)=>{
        const request=this.db!.transaction('game').objectStore('game').get(slot)
        request.onsuccess=()=>resolve(request.result)
        request.onerror=()=>reject()
      })
      const current=await read(key)
      if(current)return restore(current)
      return this.importGarage(await read('havoc-v1'))
    } catch {
      try {
        const v = localStorage.getItem(key)
        return v ? restore(JSON.parse(v)) : this.importGarage(JSON.parse(localStorage.getItem('havoc-v1')||'null'))
      } catch {
        this.temporary = true
        return fresh()
      }
    }
  }
  private importGarage(old?:Save){
    const profile=old?restore(old):fresh()
    profile.best={}
    profile.cup=null
    return profile
  }
  save(s: Save) {
    const fallback = () => {
      try {
        localStorage.setItem(key, JSON.stringify(s))
      } catch {
        this.temporary = true
      }
    }
    try {
      if (!this.db) return fallback()
      const tx = this.db.transaction('game', 'readwrite')
      tx.onabort = fallback
      tx.objectStore('game').put(s, key)
    } catch {
      fallback()
    }
  }
}
