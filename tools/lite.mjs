// Makes the smaller skies and textures that phones download from the website.
// usage: node tools/lite.mjs   needs: ffmpeg on PATH
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
mkdirSync('assets/lite', { recursive: true })
const shrink = (name, width, height, ...options) =>
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `assets/${name}`, '-vf', `scale=${width}:${height}:flags=area`, ...options, `assets/lite/${name}`], { stdio: 'inherit' })
for (const sky of ['sky.hdr', 'dawn.hdr']) shrink(sky, 1024, 512)
for (const texture of ['road', 'road-normal', 'rock', 'rock-normal']) shrink(`${texture}.jpg`, 512, 512, '-q:v', '4')
