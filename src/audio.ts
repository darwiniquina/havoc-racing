import { clamp, delta } from './data'
import type { Save } from './save'
import type { Race, Racer, Sound } from './race'

const urls = import.meta.glob<string>('../assets/audio/*.ogg', { eager: true, query: '?url', import: 'default' })
const file = (name: string) => urls[`../assets/audio/${name}.ogg`]
const songs = ['song1', 'song2', 'song3', 'final', 'menu']
const clips = Object.keys(urls)
  .map((path) => path.slice(path.lastIndexOf('/') + 1, -4))
  .filter((name) => !songs.includes(name))

type Cue = Sound | 'nav' | 'select' | 'start' | 'horn' | 'count' | 'go' | 'finish'
type Scene = 'menu' | 'race' | 'pause'
/** Clips per cue, how far the music dips under it, and the shortest gap between repeats in seconds. */
const cues: Partial<Record<Cue, { clips: string[]; dip?: number; gap?: number }>> = {
  crash: { clips: ['crash1', 'crash2'], dip: 0.5, gap: 0.6 },
  hit: { clips: ['hit1', 'hit2', 'scrape'], dip: 0.25, gap: 0.3 },
  bump: { clips: ['tyres'], dip: 0.2, gap: 0.4 },
  blast: { clips: ['blast'], dip: 0.5, gap: 0.4 },
  boost: { clips: ['boost'], dip: 0.3, gap: 0.5 },
  drift: { clips: ['boost'], dip: 0.3, gap: 0.5 },
  land: { clips: ['land'], gap: 0.3 },
  jump: { clips: ['trick'], gap: 0.5 },
  trick: { clips: ['trick'], gap: 0.25 },
  fire: { clips: ['shot1', 'shot2'] },
  shield: { clips: ['shield'], gap: 0.3 },
  pickup: { clips: ['pickup'] },
  coin: { clips: ['coin'] },
  lap: { clips: ['lap'], dip: 0.3 },
  horn: { clips: ['horn'], gap: 0.5 },
  nav: { clips: ['nav'], gap: 0.04 },
  select: { clips: ['select'] },
  start: { clips: ['start'] },
}
/** Nothing the game plays can pass this sample level (-6 dBFS), whatever the sliders say. */
export const ceiling = 0.5
/** Loudness curve for a 0-10 slider, where `unity` leaves the mix as it was made. */
export const fader = (step: number, unity: number) => (step / unity) ** 1.5
/** Playback speed of an engine loop: idle to redline, kept low enough not to whine. */
export function revs(rpm: number, deep: boolean) {
  const u = clamp((rpm - 880) / 6700)
  return deep ? 0.95 + u * 1.75 : 0.55 + u * 0.95
}
const deep = (c: Racer) => c.spec.kind === 'Muscle' || c.spec.kind === 'Pickup'

function limitCurve() {
  const curve = new Float32Array(4097)
  const knee = ceiling * 0.7
  for (let i = 0; i < curve.length; i++) {
    const x = i / 2048 - 1,
      a = Math.abs(x)
    const y = a < knee ? a : knee + (ceiling - knee) * Math.tanh((a - knee) / (ceiling - knee))
    curve[i] = Math.sign(x) * y
  }
  return curve
}

interface Loop {
  src: AudioBufferSourceNode
  tone: BiquadFilterNode
  pan: StereoPannerNode
  vol: GainNode
  clip: string
}

export class AudioEngine {
  private ctx?: AudioContext
  private master!: GainNode
  private music!: GainNode
  private dip!: GainNode
  private hush!: BiquadFilterNode
  private effects!: GainNode
  private clips = new Map<string, AudioBuffer>()
  private tracks = new Map<string, Promise<AudioBuffer>>()
  private wanted = ''
  private song?: { src: AudioBufferSourceNode; vol: GainNode }
  private loops: Loop[] = []
  private wind?: GainNode
  private skids: GainNode[] = []
  private last = new Map<string, number>()
  private turn = new Map<string, number>()
  private race?: Race
  private scene: Scene = 'menu'
  constructor(private s: Save) {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void this.ctx?.suspend()
      else if (this.s.sound) void this.ctx?.resume()
    })
  }
  unlock() {
    if (!this.s.sound) return
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume()
      return
    }
    const a = (this.ctx = new AudioContext())
    // music + effects -> limiter -> fixed ceiling -> volume slider
    this.master = a.createGain()
    const wall = a.createWaveShaper()
    wall.curve = limitCurve()
    const limiter = a.createDynamicsCompressor()
    limiter.threshold.value = -12
    limiter.knee.value = 4
    limiter.ratio.value = 14
    limiter.attack.value = 0.002
    limiter.release.value = 0.18
    // The compressor node adds its own make-up gain; take it back out.
    const trim = a.createGain()
    trim.gain.value = 0.5
    limiter.connect(trim).connect(wall).connect(this.master).connect(a.destination)
    this.music = a.createGain()
    this.dip = a.createGain()
    this.hush = a.createBiquadFilter()
    this.hush.type = 'lowpass'
    this.hush.frequency.value = 18000
    this.hush.connect(this.dip).connect(this.music).connect(limiter)
    // Several effects at once are pulled together before they reach the music.
    const glue = a.createDynamicsCompressor()
    glue.threshold.value = -26
    glue.knee.value = 8
    glue.ratio.value = 4
    glue.attack.value = 0.004
    glue.release.value = 0.16
    this.effects = a.createGain()
    const glueTrim = a.createGain()
    glueTrim.gain.value = 0.32
    glue.connect(glueTrim).connect(this.effects).connect(limiter)
    this.bus = glue
    this.volume(true)
    void this.prepare(a)
    this.choose()
  }
  private bus!: AudioNode
  private async decode(name: string) {
    return this.ctx!.decodeAudioData(await (await fetch(file(name))).arrayBuffer())
  }
  private async prepare(a: AudioContext) {
    await Promise.all(
      clips.map(async (name) => {
        try {
          this.clips.set(name, await this.decode(name))
        } catch (e) {
          console.warn('Sound unavailable:', name, e)
        }
      }),
    )
    // Player's engine, then the two closest rivals.
    for (let i = 0; i < 3; i++) this.loops.push(this.loop(a, 'engine-fast'))
    this.skids = ['skid', 'skid-hard'].map((name) => this.loop(a, name).vol)
    const noise = a.createBuffer(1, a.sampleRate * 2, a.sampleRate)
    const data = noise.getChannelData(0)
    let v = 0
    for (let i = 0; i < data.length; i++) data[i] = v = v * 0.94 + (Math.random() * 2 - 1) * 0.06
    const src = a.createBufferSource()
    src.buffer = noise
    src.loop = true
    this.wind = a.createGain()
    this.wind.gain.value = 0
    src.connect(this.wind).connect(this.bus)
    src.start()
  }
  private loop(a: AudioContext, clip: string): Loop {
    const vol = a.createGain(),
      tone = a.createBiquadFilter(),
      pan = a.createStereoPanner()
    vol.gain.value = 0
    tone.type = 'lowpass'
    tone.frequency.value = 5000
    tone.connect(vol).connect(pan).connect(this.bus)
    const l = { tone, vol, pan, clip } as Loop
    this.feed(l, clip)
    return l
  }
  private feed(l: Loop, clip: string) {
    l.src?.stop()
    l.src?.disconnect()
    l.src = this.ctx!.createBufferSource()
    l.src.buffer = this.clips.get(clip) ?? null
    l.src.loop = true
    l.src.connect(l.tone)
    l.src.start()
    l.clip = clip
  }
  volume(now = false) {
    const a = this.ctx
    if (!a) return
    const set = (g: GainNode, v: number) =>
      now ? (g.gain.value = v) : g.gain.setTargetAtTime(v, a.currentTime, 0.03)
    set(this.master, this.s.sound ? Math.min(1, fader(this.s.level, 10)) : 0)
    set(this.music, fader(this.s.tune, 7))
    set(this.effects, fader(this.s.effects, 7))
  }
  /** Starts, crossfades or keeps the song that fits what is on screen. */
  private choose() {
    const a = this.ctx
    if (!a) return
    const r = this.scene === 'menu' ? undefined : this.race
    const name = !r ? 'menu' : isFinite(r.laps) && r.laps > 1 && r.player.lap >= r.laps ? 'final' : songs[r.track.index % 3]
    this.hush.frequency.setTargetAtTime(this.scene === 'pause' ? 500 : 18000, a.currentTime, 0.12)
    if (name === this.wanted) return
    this.wanted = name
    const fade = name === 'final' ? 0.25 : 0.5
    if (this.song) {
      this.song.vol.gain.setTargetAtTime(0, a.currentTime, fade / 2)
      this.song.src.stop(a.currentTime + fade * 4)
      this.song = undefined
    }
    // Decoded songs are large, so only the current one and the final lap's stay in memory.
    for (const key of this.tracks.keys()) if (key !== name && key !== 'final') this.tracks.delete(key)
    const get = (key: string) => {
      const ready = this.tracks.get(key) ?? this.decode(key)
      this.tracks.set(key, ready)
      return ready
    }
    get(name)
      .then((buffer) => {
        if (this.wanted !== name || this.song) return
        const src = a.createBufferSource(),
          vol = a.createGain()
        src.buffer = buffer
        src.loop = true
        vol.gain.value = 0
        vol.gain.setTargetAtTime(1, a.currentTime, 0.12)
        src.connect(vol).connect(this.hush)
        src.start()
        src.onended = () => vol.disconnect()
        this.song = { src, vol }
        if (r && isFinite(r.laps) && name !== 'final') get('final').catch(() => this.tracks.delete('final'))
      })
      .catch((e) => {
        this.tracks.delete(name)
        console.warn('Song unavailable:', name, e)
      })
  }
  private duck(depth: number) {
    const g = this.dip.gain,
      t = this.ctx!.currentTime
    g.cancelScheduledValues(t)
    g.setTargetAtTime(1 - depth, t, 0.025)
    g.setTargetAtTime(1, t + 0.35, 0.3)
  }
  private tone(hz: number, len: number, amount: number, when = 0) {
    const a = this.ctx!,
      t = a.currentTime + when
    const osc = a.createOscillator(),
      gain = a.createGain()
    osc.type = 'triangle'
    osc.frequency.value = hz
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(amount, t + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + len)
    osc.connect(gain).connect(this.bus)
    osc.start(t)
    osc.stop(t + len + 0.01)
  }
  play(kind: Cue) {
    const a = this.ctx
    if (!a || !this.s.sound || a.state !== 'running') return
    if (kind === 'count') return this.tone(440, 0.26, 0.13)
    if (kind === 'go') return this.tone(880, 0.6, 0.13)
    if (kind === 'finish') {
      this.duck(0.6)
      ;[523, 659, 784, 1047].forEach((n, i) => this.tone(n, i === 3 ? 0.9 : 0.3, 0.12, i * 0.13))
      return
    }
    // Boost sounds grow with the level reached: a higher charge note, then a deeper blast under Gold and Fire.
    const car = this.race?.player
    const stage = kind === 'charge' ? (car?.drift.stage ?? 1) : kind === 'boost' || kind === 'drift' ? (car?.chassis.boostStage ?? 0) : 0
    const cue = kind === 'charge' ? { clips: ['charge' + clamp(stage, 1, 3)] } : cues[kind]
    if (!cue) return
    const t = a.currentTime
    const { clips, gap = 0.08, dip = 0 }: { clips: string[]; gap?: number; dip?: number } = cue
    if (t - (this.last.get(clips[0]) ?? -9) < gap) return
    this.last.set(clips[0], t)
    // Step through the takes so the same one never plays twice in a row.
    const n = this.turn.get(clips[0]) ?? 0
    this.turn.set(clips[0], n + 1)
    const buffer = this.clips.get(clips[n % clips.length])
    if (!buffer) return
    const src = a.createBufferSource()
    src.buffer = buffer
    if (dip) src.playbackRate.value = 0.95 + Math.random() * 0.08
    if (stage > 3) src.playbackRate.value = kind === 'charge' ? Math.min(1.6, 1 + (stage - 3) * 0.1) : 0.85
    src.connect(this.bus)
    src.start()
    if (dip) this.duck(dip)
    if (stage > 3 && kind !== 'charge') this.play('blast')
  }
  /** Leaves the race loops silent and moves the music to the menu or a muffled pause. */
  rest(scene: Exclude<Scene, 'race'>) {
    this.scene = scene
    if (scene === 'menu') this.race = undefined
    this.choose()
    const a = this.ctx
    if (!a) return
    for (const g of [...this.loops.map((l) => l.vol), ...this.skids, this.wind])
      g?.gain.setTargetAtTime(0, a.currentTime, 0.06)
  }
  update(race: Race, gas: number) {
    this.race = race
    this.scene = 'race'
    const a = this.ctx
    if (!a) return
    this.choose()
    const [own, ...others] = this.loops
    if (!own || !this.wind) return
    const set = (param: AudioParam, n: number, slow = 0.06) => param.setTargetAtTime(n, a.currentTime, slow)
    const car = race.player,
      m = car.chassis,
      speed = Math.abs(car.speed)
    const engine = (l: Loop, c: Racer) => {
      const clip = deep(c) ? 'engine-v8' : 'engine-fast'
      if (l.clip !== clip) this.feed(l, clip)
      set(l.src.playbackRate, revs(c.chassis.rpm, deep(c)))
    }
    engine(own, car)
    set(own.tone.frequency, 900 + gas * 2100 + m.rpm * 0.25)
    set(own.vol.gain, car.emp ? 0.12 : car.stun ? 0.3 : car.air ? 0.5 : (0.55 + gas * 0.45) * (m.shift ? 0.5 : 1))
    set(this.wind.gain, clamp(speed / 75) ** 2 * 0.16 + (car.air ? 0.08 : 0), 0.15)
    // Gentle slides use the smooth screech; hard ones and spins blend in the sharp take.
    const slide = car.air || speed < 5 ? 0 : car.spin ? 1 : clamp((Math.abs(m.slip) - 0.07) * 2.6)
    set(this.skids[0].gain, slide * (1 - slide * 0.6) * 0.95, 0.09)
    set(this.skids[1].gain, slide * slide * 0.75, 0.09)
    const near = race.racers
      .filter((r) => r !== car && !r.done)
      .map((r) => ({ r, d: Math.hypot(r.x - car.x, r.z - car.z) }))
      .sort((p, q) => p.d - q.d)
    others.forEach((l, i) => {
      const n = near[i]
      if (!n || n.d > 60) return set(l.vol.gain, 0, 0.15)
      engine(l, n.r)
      const bearing = delta(Math.atan2(n.r.x - car.x, car.z - n.r.z) - car.heading)
      set(l.pan.pan, Math.sin(bearing) * 0.7, 0.12)
      set(l.tone.frequency, 2200 - n.d * 22, 0.12)
      set(l.vol.gain, 0.4 * (1 - n.d / 60) ** 2, 0.15)
    })
  }
}
