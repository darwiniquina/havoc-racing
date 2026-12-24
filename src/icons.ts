const paths: Record<string, string> = {
  race: 'M4 22V3m0 1c6-4 9 4 17 0v11c-8 4-11-4-17 0M5 7h4v4H5m4 1h4v3h-4m4-8h4v4h-4m4 1h3',
  trophy: 'M6 3h12v5c0 6-3 8-6 8s-6-2-6-8zM6 5H2q0 8 6 8m10-8h4q0 8-6 8m-4 3v4m-5 1h10',
  stunt: 'M4 10a8 8 0 1 1 2 8M1 6l2 5 5-2m5-3-5 7h4l-1 5 5-7h-4z',
  clock: 'M12 7a7 7 0 1 0 .01 0M10 3h4m-2 0v4m0 7 4-4m1-4 2 2',
  duel: 'M4 3l16 18m-5-2 5-5M5 8 3 2l6 2m8 5 4-6-6 2M4 21l6-7m-7 0 6 6',
  free: 'M3 21 8 3m13 18L16 3M12 19v-5m0-4V7m0-3V3',
  arrow: 'm8 5 7 7-7 7',
  back: 'm15 5-7 7 7 7',
  double: 'm4 5 7 7-7 7m9-14 7 7-7 7',
  volume: 'M3 9v6h5l6 5V4L8 9zm14-1q4 4 0 8m3-11q6 7 0 14',
  mute: 'M3 9v6h5l6 5V4L8 9zm14 0 6 6m0-6-6 6',
  settings:
    'm9 4 1-2h4l1 2 2 1 3-.3 2 3.6-2 2v3.5l2 2-2 3.6-3-.4-2 1-1 2h-4l-1-2-2-1-3 .4-2-3.6 2-2v-3.5l-2-2 2-3.6L7 5zM12 8a4 4 0 1 0 .01 0',
  gamepad: 'M7 6h10q3 0 4 6l1 5q0 5-6-1H8q-6 6-6 1l1-5q1-6 4-6zM6 11h4m-2-2v4m7-1h.2m2.8-2h.2',
  wrench: 'M21 4 16 9l-3-3 5-5a6 6 0 0 0-8 8L2 17a3 3 0 0 0 5 5l8-8a6 6 0 0 0 6-10z',
  garage: 'M2 20V7l10-5 10 5v13m-16 0v-9h12v9m-12-5h12M6 19h12',
  car: 'M3 18v-7l3-6h12l3 6v7zM3 11h18M5 15h3m8 0h3M5 19v2m14-2v2',
  start: 'M4 4h8l8 8-8 8H4l8-8z',
  credit: 'M12 2a10 10 0 1 0 .01 0M15 8H9l-2 8h7',
  star: 'm12 2 3 7 7 .5-5 5 1 7-6-3.6L6 22l1-7-5-5 7-.5z',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
  pause: 'M7 4v16m10-16v16',
  help: 'M12 2a10 10 0 1 0 .01 0M8 9a4 4 0 1 1 5 4l-1 2m0 3v.1',
  full: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  recover: 'M4 12a8 8 0 1 0 3-6M7 1v5h5',
  camera: 'M2 7h4l2-3h8l2 3h4v13H2zM12 9a4 4 0 1 0 .01 0',
  rear: 'M2 5h20v9q-10 5-20 0zM12 17v4M7 8l-2 3',
  map: 'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zm6-2v16m6-14v16',
  check: 'm3 13 6 6 12-14',
}
export const symbols = ['race', 'trophy', 'stunt', 'clock', 'duel', 'free']
export function icon(name: string) {
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}" fill="none" stroke="currentColor" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round"/></svg>`
}
export const logo = `<h1 class="logo" aria-label="Havoc Racing"><strong>HAVOC</strong><span><i></i>RACING<i></i></span></h1>`
