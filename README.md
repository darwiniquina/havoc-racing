# Havoc Racing

**Drift hard, flip off ramps and turn every clean landing into boost.** Havoc Racing is a cross-platform 3D arcade racer. It runs in the browser on computers, phones and tablets, with nothing to install.

### [▶ Play it now](https://darwiniquina.github.io/havoc-racing/)

Play with a keyboard, a gamepad or touch. The first load is about 5 MB on a phone and 16 MB on a computer, and music loads as you play.

![A yellow hypercar barrel rolls off a ramp on Furnace Run, lands cleanly and fires its boost](docs/media/gameplay.webp)

## Why it's fun

- **Tricks pay off.** Backflips, barrel rolls, flat spins and corkscrews earn boost when you land them. Harder tricks earn more, and a bad landing means a wipeout.
- **Drifts charge up.** Hold a slide to climb from blue to orange, purple, gold and fire, then release it for a turbo.
- **Combos build.** Link drifts and tricks within a few seconds to multiply the boost.
- **Rivals fight back.** Race up to seven computer drivers with their own styles and ten power-ups, from seekers and EMPs to mines and shields.
- **There's more to find.** Shortcuts, hidden badges and broken road spans are spread around the circuits.

![A car mid-corkscrew between two rivals on Furnace Run](docs/media/corkscrew.jpg)

## Play it on your phone

Open the same link and hold your phone sideways. The touch controls appear on their own: steer with your left thumb, and use Gas, Drift and Trick with your right.

| | |
| --- | --- |
| ![Drifting a pink muscle car on a phone, with the stick and Drift button held](docs/media/phone-drift.jpg) **Hold Drift and steer to charge a turbo** | ![A car upside down in a corkscrew on a phone, with the stick and Trick button held](docs/media/phone-corkscrew.jpg) **Hold Trick and push the stick to flip** |

Phones get smaller textures and start on Low graphics to load faster. You can raise the graphics in Settings, or set **Touch controls** to On to try the buttons on a computer.

## Six circuits

Each one can be raced in both directions.

| | |
| --- | --- |
| ![Drifting through Dustfall Canyon](docs/media/dustfall-canyon.jpg) **Dustfall Canyon** | ![Boosting past containers in Harbor Havoc](docs/media/harbor-havoc.jpg) **Harbor Havoc** |
| ![Drifting under the lights of Neon Heights](docs/media/neon-heights.jpg) **Neon Heights** | ![Chaining drifts through Pinebreak Pass](docs/media/pinebreak-pass.jpg) **Pinebreak Pass** |
| ![Climbing a ramp in a pack on Furnace Run](docs/media/furnace-run.jpg) **Furnace Run** | ![Firing a purple turbo on Coastal Riot](docs/media/coastal-riot.jpg) **Coastal Riot** |

## Twelve cars, six modes

Start with three cars and earn credits to unlock the other nine. They differ in speed, handling, weight, air control and more, and come in ten paint colors.

![The garage, showing the Outlaw and its stats](docs/media/garage.jpg)

| Mode | Goal |
| --- | --- |
| Quick Race | Beat seven rivals over three laps |
| Championship | Score points across all six circuits |
| Stunt Challenge | Bank as many trick points as you can in two minutes |
| Time Trial | Set your fastest lap on a clear track |
| Showdown | Beat an expert rival in a two-lap duel |
| Free Ride | Explore and practice with no timer |

## Quick controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Drive and steer | W, A, S, D | Gas, Brake and the left stick |
| Drift | Hold Space while turning | Hold Drift while steering |
| Tricks | In the air, hold Left Shift + arrow keys | In the air, hold Trick and push the stick |
| Use items | Q, E | Tap the item |
| Recover | F | Tap ↺ |

Let go of the trick controls before you land so the car can level out. Gamepads work too, and keyboard and gamepad controls can be changed. The [player guide](docs/GUIDE.md) has the full controls, a first-trick walkthrough and scoring details.

## Under the hood

Built with TypeScript, Three.js, Rapier and Vite.

- **Custom driving model:** a 120 Hz simulation handles weight transfer, suspension, tire slip, drifting and airborne rotation. Rapier resolves contact between cars.
- **Generated worlds:** track meshes, roadside objects, road markings and signs are built in code when a race loads.
- **One offline file:** the build packs the models, physics, music and sound into a single HTML file that runs without a server.
- **Automated checks:** tests cover physics, items, saves and progression. Simulated drives cover every circuit in both directions.

### Run it locally

You'll need Node.js 24.

```sh
npm ci
npm run dev
```

`npm run build` creates the standalone game in `release/`, and `npm run build:site` creates the website in `site/`. See the [development notes](docs/DEVELOPMENT.md) for the tests and code layout.

## Good to know

Havoc Racing is single-player. It needs a browser with WebGL 2. There is no online multiplayer. Progress is saved in your browser, so it doesn't carry over between devices.

## Credits

Music and sound effects are CC0 recordings, including music by Komiku and Loyalty Freak Music. Skies and surface textures come from Poly Haven (CC0). See the [audio sources](assets/audio/sources.json) and [third-party notices](THIRD-PARTY-NOTICES.txt).
