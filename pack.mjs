import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
const read = (path) => readFileSync(path, 'utf8')
const licenses = [
  'Three.js including GLTFLoader and BufferGeometryUtils\n' + read('node_modules/three/LICENSE'),
  'Rapier 3D for JavaScript (Dimforge)\n' + read('node_modules/typescript/LICENSE.txt'),
  'Barlow\n' + read('node_modules/@fontsource/barlow/LICENSE'),
  "Photographic skies, pavement and rock textures\nPoly Haven (https://polyhaven.com), released under CC0 1.0 Universal.\nhttps://creativecommons.org/publicdomain/zero/1.0/",
  "Music and sound effects, released under CC0 1.0 Universal\nMusic by Komiku (Cat Race Challenge; Level 1 - Jump and shoot stuff 101; Road 3 Fight; Action Chasing) and Loyalty Freak Music (Roller Fever).\nVehicle, crash and whoosh recordings from the USC Cinema / Sunset Editorial Collection (https://archive.org).\nDigital Audio and Interface Sounds by Kenney (https://www.kenney.nl).\nhttps://creativecommons.org/publicdomain/zero/1.0/",
  'Barlow Condensed\n' + read('node_modules/@fontsource/barlow-condensed/LICENSE'),
].join('\n\n')
const notices = '<script type="text/plain" id="third-party-licenses">' + licenses + '</script></body>'
if (process.argv[2] === 'site') {
  // The website keeps its files separate, so a browser fetches only what it needs.
  writeFileSync('site/index.html', read('site/index.html').replace('</body>', () => notices))
  process.exit()
}
const js = read('dist/game.js').replace(/<\/script/gi, '<\\/script')
const html = read('dist/index.html')
  .replace(/<script[^>]*><\/script>/, '')
  .replace(
    '</body>',
    () =>
      '<script>' +
      js +
      '</script>\n' +
      notices,
  )
if (!html.includes('@font-face') || !html.includes('data:font') || /<script [^>]*src=/.test(html))
  throw Error('Missing bundled assets')
mkdirSync('release', { recursive: true })
writeFileSync('release/Havoc Racing v2.html', html)
console.log('Standalone game:', (Buffer.byteLength(html) / 1048576).toFixed(2), 'MiB')
