# Havoc Racing v2

A single-player arcade racer with original 3D cars, six circuits, air tricks, drifting and power-ups. Races run locally against up to seven computer drivers.

## Play

Open **Havoc Racing v2.html** in a desktop browser with WebGL 2 enabled. The standalone build contains the game, models, fonts, physics engine, music and sound effects. It works offline. Press Enter twice on a fresh profile to start a Quick Race. Select Free Ride to practice.

Progress is stored in the browser. Keep using the same browser profile and file location. Moving the file, clearing site data, private browsing or restrictions on local files can affect saved progress. A local development server uses a separate save. Version 2 keeps its own save. On first launch it copies credits, cars and settings from version 1 if the browser can see them, and starts with fresh records. Version 1 progress is left alone.

| Action | Keyboard | Classic gamepad |
| --- | --- | --- |
| Throttle | W | Cross / A |
| Brake and reverse | S | Square / X |
| Steer | A, D | Left stick or D-pad |
| Handbrake | Space | Circle / B |
| Stunt modifier | Left Shift | R2 / RT |
| Flip and roll | Modifier + arrows | Modifier + left stick |
| Horizontal spin | Modifier + A or D | Modifier + right stick |
| Use left or right item | Q, E | L1, L2 |
| Rear view | R | R1 |
| Change camera | C | Triangle / Y |
| Recover | F | Right stick click |
| Horn | H | Left stick click |
| Pause | Esc | Start |

Select **Controls** to change bindings or choose the Modern layout with trigger throttle. The game uses the first connected controller reported by the browser. Standard gamepad mapping is recommended. The menu uses arrow keys, Enter and Esc or the D-pad, A and B.

### Try a trick and a drift

1. Pick Free Ride on Dustfall Canyon in the Outlaw. Hold W and follow the first straight onto the green ramp.
2. Once airborne, hold Left Shift and the down arrow for about 1.1 seconds, then release both. The car winds up slowly, carries its spin and levels itself. A clean landing awards boost. Try a diagonal input for a corkscrew.
3. At the first right bend, hold W, D and Space together. The slide charges through blue, orange, purple, gold and fire, then Fire ×2, ×3 and so on for as long as it lasts, shown by the tire sparks. Release Space to fire the boost at once, even while still steering. A higher stage gives a longer, stronger kick. Wall contact, an overlong slide or driving straight cancels the charge.
4. Look for star badges and wooden gates on the inside routes. Drive around broken spans or approach them at speed. Rear view reverses the direction of seekers, vortices and ground breakers.

### Modes and progress

Trick boosts depend on complexity: more rotations, mixed axes and different moves in one jump score higher, a clean landing adds to it, and repeating a trick lowers it. Harder tricks can win a random bonus (extra level, longer boost, shield, ram or a power-up), except in Time Trial. Drifts and tricks made within a few seconds link into a chain that multiplies the boost.

Quick Race and Championship run for three laps per race. Championship saves between rounds and ranks drivers over all six tracks. Showdown is a two-lap duel against an expert. Time Trial records best laps. Stunt Challenge runs for two minutes. In Free Ride, use **Pause → End Free Ride** to bank rewards.

Three vehicles are available at the start. Collect credits at the results screen to unlock the other nine in the garage. Vehicle classes affect top speed, handling, acceleration, weight, air control and other attributes. Use Settings to change the camera, overall volume, music volume, effects volume, motion effects and graphics.

## Build from source

Use Node.js 24 and npm. Run these commands in the extracted source folder.

```sh
npm ci
npm run dev
```

For a single offline file, run `npm run build`. TypeScript checks the sources, Vite bundles the app and `pack.mjs` creates `release/Havoc Racing v2.html`. Use the file under `release` for direct opening. The development HTML at the source root requires Vite.

The car pack is already baked into `assets/cars.glb`. To regenerate it, run `tools/cars.py` with Python 3.11, bpy 4.3.0 and NumPy 1.26.4. The runtime generates the track meshes, roadside objects, road markings and signs. Music and sound effects in `assets/audio` are CC0 recordings listed in `sources.json`; `tools/sounds.py` softens them and sets their loudness. Skies, pavement grain and rock surfaces come from Poly Haven (CC0) and are stored in `assets`.

### Checks

- `npm test` runs physics, racing, item, save, progression and broken-span checks.
- `npx vitest run qa/tricks.test.ts` flies about 100 jumps and laps every circuit at extreme boost. `node qa/levels.mjs` captures the boost levels, landings and wipeouts.
- `npm run routes` simulates every circuit in both directions and checks the first backflip.
- `npm run browser` runs keyboard, simulated-controller and graphics-memory tests on the standalone file after a build. These use Playwright Core with a local Edge installation. The tests use disposable browser profiles and a controlled frame clock.
- `node qa/perf.mjs` samples real-time rendering on all six tracks on the local machine in headless Edge. Frame rate depends on graphics settings, drivers and hardware.

### Code layout

- `src/attitude.ts` turns the car as one solid body in the air, on touchdown and in a wipeout.
- `src/race.ts`, `stunts.ts` and `rivals.ts` implement the 120 Hz driving simulation, combat, AI and scoring. Rapier resolves vehicle contact. Custom controls govern steering, traction, scripted crash recovery, airborne rotation and ground height using a sampled road surface.
- `chassis.ts` models weight transfer, suspension, tire slip and drift turbo. `surface.ts` loads the photographic materials and `garage.ts` builds the pit garage.
- `track.ts` and `themes.ts` define the routes. `world.ts`, `scenery.ts`, `art.ts`, `car.ts` and `view.ts` render the world and vehicles using Three.js.
- `main.ts` connects the menus, Web Audio, controls, HUD and save system. `progress.ts` awards credits and championship points.
- Third-party notices for Three.js, Rapier, the Barlow fonts and Poly Haven are embedded in the standalone HTML under `third-party-licenses` and included in this source archive.

This game targets desktop browsers. It has no touch controls, network multiplayer, cloud sync or external account system.
