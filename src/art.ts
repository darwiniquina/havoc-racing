import * as T from 'three'
import { random, TAU } from './data'

// The road markings and signs are painted on local canvases.
export function texture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const a = document.createElement('canvas')
  a.width = w
  a.height = h
  draw(a.getContext('2d')!)
  const map = new T.CanvasTexture(a)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
export function radial(core: string, edge: string) {
  return texture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, core)
    g.addColorStop(0.52, core)
    g.addColorStop(1, edge)
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
}
export function asphalt(color: number, night: boolean) {
  const rand = random(51)
  const map = texture(1024, 1024, (c) => {
    c.fillStyle = '#' + color.toString(16).padStart(6, '0')
    c.fillRect(0, 0, 1024, 1024)
    for (let j = 0; j < 440; j++) {
      c.fillStyle = rand() < 0.5 ? '#00000009' : '#ffffff04'
      c.fillRect(rand() * 1024, 0, rand() * 32, 1024)
    }
    for (let i = 0; i < 3; i++) {
      c.save()
      c.translate(rand() * 900, rand() * 1024)
      for (let j = 0; j < 2; j++) {
        c.beginPath()
        c.moveTo(j * 60, 0)
        c.quadraticCurveTo(180 + j * 60, -190, 65 + j * 60, -500)
        c.lineWidth = 10
        c.strokeStyle = '#0b091231'
        c.stroke()
      }
      c.restore()
    }
    c.fillStyle = '#11112165'
    c.fillRect(0, 0, 1024, 3)
    for (const s of [1, -1]) {
      c.save()
      if (s < 0) {
        c.translate(1024, 0)
        c.scale(-1, 1)
      }
      c.fillStyle = night ? '#e24aff' : '#ffbb32'
      c.fillRect(9, 0, 10, 1024)
      c.fillStyle = night ? '#66ecff' : '#fff7db'
      c.fillRect(27, 0, 5, 1024)
      c.fillStyle = '#f6f3ff93'
      for (let j = 0; j < 4; j++) c.fillRect(341, j * 256, 7, 119)
      c.restore()
    }
    const data = c.getImageData(0, 0, 1024, 1024),
      a = data.data
    for (let i = 0; i < a.length; i += 4) {
      const k = (rand() - 0.5) * 20
      a[i] += k
      a[i + 1] += k
      a[i + 2] += k
    }
    c.putImageData(data, 0, 0)
  })
  map.wrapT = T.RepeatWrapping
  return map
}
export function chevrons(ramp = false) {
  return texture(512, 256, (c) => {
    c.fillStyle = '#141923'
    c.fillRect(0, 0, 512, 256)
    c.fillStyle = ramp ? '#00e3ea' : '#ffe622'
    c.fillRect(0, 0, 512, 9)
    c.fillRect(0, 247, 512, 9)
    for (let i = 0; i < 3; i++) {
      c.beginPath()
      const x = 12 + i * 163
      c.moveTo(x, 23)
      c.lineTo(x + 78, 23)
      c.lineTo(x + 155, 128)
      c.lineTo(x + 78, 233)
      c.lineTo(x, 233)
      c.lineTo(x + 73, 128)
      c.fill()
    }
  })
}
export function rampTex() {
  return texture(512, 1024, (c) => {
    c.fillStyle = '#172330'
    c.fillRect(0, 0, 512, 1024)
    for (let i = 0; i < 128; i++) {
      c.fillStyle = i % 8 ? '#384256' : '#687383'
      c.fillRect(0, i * 8, 512, 2)
    }
    for (let i = 0; i < 4; i++) {
      const y = i * 226 + 52
      c.fillStyle = i % 2 ? '#b8ff33' : '#edff71'
      c.beginPath()
      c.moveTo(51, y + 114)
      c.lineTo(256, y)
      c.lineTo(461, y + 114)
      c.lineTo(461, y + 192)
      c.lineTo(256, y + 78)
      c.lineTo(51, y + 192)
      c.fill()
    }
    c.fillStyle = '#ff6823'
    for (const x of [0, 485]) c.fillRect(x, 0, 27, 1024)
  })
}
export function banner(title: string, small: string, accent: string) {
  return texture(1024, 176, (c) => {
    c.fillStyle = '#101624'
    c.fillRect(0, 0, 1024, 176)
    c.fillStyle = accent
    c.fillRect(0, 0, 1024, 7)
    c.fillRect(0, 168, 1024, 8)
    c.textAlign = 'center'
    c.fillStyle = 'white'
    c.font = 'italic 900 108px Condensed, Impact, sans-serif'
    c.fillText(title.toUpperCase(), 512, 112, 680)
    c.font = 'bold 23px Barlow, sans-serif'
    c.fillStyle = accent
    c.fillText(small.toUpperCase().split('').join(' '), 512, 148)
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 5; j++) {
        if ((i + j) % 2 === 0) for (const x of [0, 890]) c.fillRect(x + i * 27, 21 + j * 27, 27, 27)
      }
  })
}
export function roadStamp() {
  return texture(1024, 128, (c) => {
    for (let i = 0; i < 32; i++)
      for (let j = 0; j < 4; j++) {
        c.fillStyle = (i + j) % 2 ? '#ffffff' : '#191929'
        c.fillRect(i * 32, j * 32, 32, 32)
      }
  })
}
export function doorNumber(n: number) {
  return texture(256, 128, (c) => {
    c.textAlign = 'center'
    c.font = 'italic 900 117px Condensed, Impact, sans-serif'
    c.strokeStyle = '#0e1122'
    c.lineWidth = 12
    const name = String(n).padStart(2, '0')
    c.strokeText(name, 130, 102)
    c.fillStyle = '#ffffff'
    c.fillText(name, 130, 102)
  })
}
export function badge(kind: number) {
  return texture(128, 128, (c) => {
    c.translate(64, 64)
    c.fillStyle = '#10202d'
    c.strokeStyle = kind ? '#ffcd35' : '#3bf5ee'
    c.lineWidth = 10
    c.beginPath()
    c.arc(0, 0, 56, 0, TAU)
    c.fill()
    c.stroke()
    c.fillStyle = kind ? '#ffdb32' : '#e4fffa'
    if (kind) {
      c.beginPath()
      for (let i = 0; i < 10; i++) {
        const a = i * Math.PI * 0.2,
          r = i % 2 ? 19 : 39
        c.lineTo(r * Math.sin(a), -r * Math.cos(a))
      }
      c.fill()
    } else {
      c.font = 'italic 900 93px Condensed, Impact, sans-serif'
      c.textAlign = 'center'
      c.fillText('?', -2, 32)
    }
  })
}
export function dispose(root: T.Object3D) {
  const seen = new Set<T.BufferGeometry | T.Material | T.Texture>()
  root.traverse((o) => {
    if (o instanceof T.InstancedMesh) o.dispose()
    if (o instanceof T.DirectionalLight)o.shadow.dispose()
    if (o instanceof T.Mesh || o instanceof T.Sprite || o instanceof T.Line || o instanceof T.Points) {
      seen.add(o.geometry)
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        seen.add(m)
        for (const tex of [m.map,m.normalMap,m.roughnessMap])if(tex&&!tex.userData.shared)seen.add(tex)
      }
    }
  })
  seen.forEach((o) => o.dispose())
  root.clear()
}
