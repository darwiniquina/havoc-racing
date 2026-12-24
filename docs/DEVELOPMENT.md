# Development

[Back to the README](../README.md)

## Build from source

Use Node.js 24 and npm. Run these commands in the project folder.

```sh
npm ci
npm run dev
```

For a single offline file, run `npm run build`. TypeScript checks the sources, Vite bundles the app and `pack.mjs` creates `release/Havoc Racing v2.html`. Use the file under `release` for direct opening. The development HTML at the source root requires Vite.

`npm run build:site` makes the website in `site/`, which is what GitHub Pages serves. It keeps assets as separate files, so music loads only when needed and phones fetch the smaller skies and textures in `assets/lite`. After changing a sky or texture, run `node tools/lite.mjs` (needs ffmpeg) to remake them.

The car pack is already baked into `assets/cars.glb`. To regenerate it, run `tools/cars.py` with Python 3.11, bpy 4.3.0 and NumPy 1.26.4. The runtime generates the track meshes, roadside objects, road markings and signs. Music and sound effects in `assets/audio` are CC0 recordings listed in `sources.json`; `tools/sounds.py` softens them and sets their loudness. Skies, pavement grain and rock surfaces come from Poly Haven (CC0) and are stored in `assets`.

## Checks

- `npm test` runs physics, racing, item, save, progression and broken-span checks.
- `npx vitest run qa/tricks.test.ts` flies about 100 jumps and laps every circuit at extreme boost. `node qa/levels.mjs` captures the boost levels, landings and wipeouts.
- `npm run routes` simulates every circuit in both directions and checks the first backflip.
- `npm run browser` runs keyboard, simulated-controller, touch and graphics-memory tests on the standalone file after a build. It also builds the website and checks what phones and computers download. These use Playwright Core with a local Edge installation. The tests use disposable browser profiles and a controlled frame clock.
- `node qa/perf.mjs` samples real-time rendering on all six tracks on the local machine in headless Edge. Frame rate depends on graphics settings, drivers and hardware.
- `node qa/shots.mjs` captures the screenshots and clip frames used in the README into `qa/sheet`. The game's own AI drives the player's car.

## Code layout

- `src/attitude.ts` turns the car as one solid body in the air, on touchdown and in a wipeout.
- `src/race.ts`, `stunts.ts` and `rivals.ts` implement the 120 Hz driving simulation, combat, AI and scoring. Rapier resolves vehicle contact. Custom controls govern steering, traction, scripted crash recovery, airborne rotation and ground height using a sampled road surface.
- `chassis.ts` models weight transfer, suspension, tire slip and drift turbo. `surface.ts` loads the photographic materials and `garage.ts` builds the pit garage.
- `touch.ts` holds the on-screen controls and phone detection. `input.ts` merges them with the keyboard and gamepad.
- `track.ts` and `themes.ts` define the routes. `world.ts`, `scenery.ts`, `art.ts`, `car.ts` and `view.ts` render the world and vehicles using Three.js.
- `main.ts` connects the menus, Web Audio, controls, HUD and save system. `progress.ts` awards credits and championship points.
- Third-party notices for Three.js, Rapier, the Barlow fonts and Poly Haven are embedded in the standalone HTML under `third-party-licenses` and included in this source archive.
