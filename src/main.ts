import { loadSurfaces } from './surface'
import RAPIER from '@dimforge/rapier3d-compat'
import { loadCars } from './car'
import { View } from './view'
import { Race, dt } from './race'
import { Input } from './input'
import { Storage } from './save'
import { AudioEngine } from './audio'
import { Hud } from './hud'
import { Menu, toast } from './menu'
import { bindTouch, coarse } from './touch'
import './style.css'

const root = document.querySelector<HTMLElement>('#ui')!
async function main() {
  const storage = new Storage()
  const [save] = await Promise.all([
    storage.load(),
    RAPIER.init(),
    loadCars(),
    loadSurfaces(),
    document.fonts.load('italic 900 96px Condensed'),
    document.fonts.load('700 16px Barlow'),
    document.fonts.load('900 16px Barlow'),
  ])
  const screen = new View(document.querySelector('#world')!)
  screen.resize(save.quality)
  screen.setMotion(save.reduced)
  const input = new Input(save)
  const audio = new AudioEngine(save)
  for (const e of ['keydown', 'pointerdown']) window.addEventListener(e, () => audio.unlock(), { once: true, capture: true })
  // Browsers only let a finger start sound once it lifts.
  window.addEventListener('pointerup', () => audio.unlock(), { capture: true })
  let race: Race | undefined
  let running = false
  let hud: Hud
  let count = 0,
    lastBeat = 0,
    acc = 0
  /** A finger was the last thing used to play, whatever the device claims to be. */
  let touched = false
  /** Automatic touch controls step aside for a gamepad that is in use. */
  const touching = () => save.touch === 1 || (save.touch === 0 && (touched || coarse()) && !input.padUsed)
  const layout = () => document.body.classList.toggle('touch', touching())
  const write = () => {
    storage.save(save)
    layout()
  }
  function resume() {
    if (!race || race.end) return
    input.clear()
    layout()
    hud = new Hud(root, race, save, !!input.padId, touching())
    hud.update(count)
    running = true
  }
  function play() {
    race?.free()
    race = new Race({ ...save.setup }, Math.floor(Math.random() * 0xffffffff))
    race.sound = (name) => audio.play(name)
    screen.start(race)
    count = 3
    lastBeat = 4
    acc = 0
    resume()
  }
  function pause() {
    if (!running) return
    running = false
    input.clear()
    audio.rest('pause')
    menu.pause()
  }
  function finish() {
    if (!race || (!running && menu.screen === 'results')) return
    running = false
    race.end = true
    input.clear()
    audio.rest('menu')
    audio.play('finish')
    menu.results(race)
  }
  function quit() {
    running = false
    audio.rest('menu')
    race?.free()
    race = undefined
    write()
    menu.home()
  }
  const menu = new Menu(root, save, input, audio, screen, { save: write, play, pause, resume, quit, finish })
  input.playing = () => running
  input.onAction = (i) => {
    if (i === 18) pause()
    if (i === 15) {
      save.camera = (save.camera + 1) % 3
      write()
    }
    if (i === 17) audio.play('horn')
  }
  bindTouch(root, input.touch, (i) => {
    if (running) input.press(i)
  })
  window.addEventListener('keydown', () => (touched = false), { capture: true })
  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return
    touched = true
    input.padUsed = false
    // Touching the screen mid-race always brings the controls up, unless they are set to Off.
    if (running && touching() && !document.querySelector('.pads')) resume()
  }, { capture: true })
  // Portrait covers the game with a prompt to turn the phone.
  matchMedia('(orientation: portrait) and (pointer: coarse)').addEventListener('change', (e) => {
    if (e.matches && touching()) pause()
  })
  layout()
  window.addEventListener('blur', pause)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause()
  })
  menu.home()
  if (storage.temporary) toast('Storage blocked · Progress lasts for this session')
  let last = performance.now(),
    lastMenu = 0
  function frame(now: number) {
    const elapsed = Math.min(0.12, Math.max(0, (now - last) / 1000))
    last = now
    input.poll()
    if (race && running) {
      if (count > 0) {
        count = Math.max(0, count - elapsed)
        const beat = Math.ceil(count)
        if (beat !== lastBeat) {
          audio.play(beat ? 'count' : 'go')
          lastBeat = beat
        }
      } else {
        acc += elapsed
        while (acc >= dt && !race.end) {
          race.step(input.take())
          acc -= dt
        }
      }
      const state = input.peek()
      screen.draw(elapsed, state.rear, save.camera)
      audio.update(race, state.throttle)
      hud.update(count)
      if (race.end) finish()
    } else if (!race && now - lastMenu >= 32) {
      screen.draw(Math.min(0.1, (now - lastMenu) / 1000))
      lastMenu = now
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
main().catch((e) => {
  console.error(e)
  root.innerHTML =
    '<div id="load">Unable to start Havoc Racing.<br>Open in a current desktop browser with WebGL 2 and hardware acceleration enabled.</div>'
})
