import * as T from 'three'
import { random } from './layout.js'

// 全部贴图开场现算，不下载任何图片，首屏体积只剩代码和豆豆。
function lattice(size, cells, rnd) {
  const g = Float32Array.from({ length: cells * cells }, rnd)
  const out = new Float32Array(size * size)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size * cells, v = y / size * cells
    const i = Math.floor(u), j = Math.floor(v)
    const a = u - i, b = v - j
    const s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b)
    const at = (p, q) => g[(q % cells) * cells + p % cells]
    out[y * size + x] = (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t
  }
  return out
}
export function fbm(size, cells, octaves, seed) {
  const rnd = random(seed), out = new Float32Array(size * size)
  let amp = .5, total = 0
  for (let o = 0; o < octaves && cells <= size; o++) {
    const layer = lattice(size, cells, rnd)
    for (let i = 0; i < out.length; i++) out[i] += layer[i] * amp
    total += amp
    amp *= .52
    cells *= 2
  }
  for (let i = 0; i < out.length; i++) out[i] /= total
  return out
}
const data = (size, bytes, srgb = false) => {
  const t = new T.DataTexture(bytes, size, size, T.RGBAFormat)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.minFilter = T.LinearMipmapLinearFilter
  t.magFilter = T.LinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  if (srgb) t.colorSpace = T.SRGBColorSpace
  t.needsUpdate = true
  return t
}
const pack = (size, pixel) => {
  const bytes = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const p = pixel(i % size, Math.floor(i / size), i)
    for (let c = 0; c < 4; c++) bytes[i * 4 + c] = Math.max(0, Math.min(255, (p[c] ?? 1) * 255))
  }
  return bytes
}
function normals(size, height, metres, strength = 1) {
  const step = metres / size * 2, w = size - 1
  return data(size, pack(size, (x, y) => {
    const at = (a, b) => height[(b & w) * size + (a & w)]
    const dx = (at(x + 1, y) - at(x - 1, y)) / step * strength, dy = (at(x, y + 1) - at(x, y - 1)) / step * strength
    const l = Math.hypot(dx, dy, 1)
    return [.5 - dx / l * .5, .5 - dy / l * .5, .5 + .5 / l]
  }))
}

// R 大尺度起伏、G 中频、B 细颗粒、A 白噪声（雪晶闪点）。
export function noiseMap() {
  const a = fbm(256, 4, 5, 1), b = fbm(256, 16, 4, 2), c = fbm(256, 64, 3, 3), rnd = random(4)
  return data(256, pack(256, (x, y, i) => [a[i], b[i], c[i], rnd()]))
}

export function planks() {
  const size = 512, rows = 8, grain = fbm(size, 4, 6, 11), rough = fbm(size, 32, 4, 12), rnd = random(13)
  const shade = Array.from({ length: rows }, () => .78 + rnd() * .3), offset = Array.from({ length: rows }, () => Math.floor(rnd() * size))
  const height = new Float32Array(size * size), albedo = new Float32Array(size * size)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const row = Math.floor(y / size * rows), v = y / size * rows - row, i = y * size + x
    const sx = (x + offset[row]) % size
    const fibre = Math.sin((grain[((y * 5) % size) * size + ((sx >> 2) % size)] * 26 + v * 9)) * .5 + .5
    const joint = Math.min(1, Math.min(v, 1 - v) * 11)
    const lap = (1 - v) * .7
    height[i] = (joint * .55 + lap * .45) * .016 + fibre * .0012
    albedo[i] = shade[row] * (.62 + .24 * fibre + .22 * rough[i]) * (.42 + .58 * joint)
  }
  return {
    map: data(size, pack(size, (x, y, i) => [albedo[i], albedo[i] * .985, albedo[i] * .96]), true),
    normalMap: normals(size, height, 1.6),
  }
}

export function stones() {
  const size = 512, rnd = random(21), n = 34, rough = fbm(size, 16, 5, 22)
  const pts = Array.from({ length: n }, () => [rnd() * size, rnd() * size, .68 + rnd() * .4])
  const height = new Float32Array(size * size), albedo = new Float32Array(size * size)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let d1 = 1e9, d2 = 1e9, tone = 1
    for (const [px, py, s] of pts) {
      const dx = Math.min(Math.abs(px - x), size - Math.abs(px - x)), dy = Math.min(Math.abs(py - y), size - Math.abs(py - y)) * 1.45
      const d = Math.hypot(dx, dy)
      if (d < d1) { d2 = d1; d1 = d; tone = s } else if (d < d2) d2 = d
    }
    const edge = Math.min(1, (d2 - d1) / 13), i = y * size + x
    height[i] = Math.sqrt(edge) * .03 + rough[i] * .009
    albedo[i] = (.32 + .68 * edge) * tone * (.6 + rough[i] * .55)
  }
  return {
    map: data(size, pack(size, (x, y, i) => [albedo[i] * .66, albedo[i] * .63, albedo[i] * .6]), true),
    normalMap: normals(size, height, 1.8),
  }
}

export function canvasTexture(w, h, draw, srgb = true) {
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h })
  draw(canvas.getContext('2d'), w, h)
  const t = new T.CanvasTexture(canvas)
  if (srgb) t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 8
  return t
}

// 一根冷杉枝：主轴 + 两侧下垂的针叶，alpha 裁切。
export function needles() {
  const rnd = random(31)
  return canvasTexture(256, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h)
    g.lineCap = 'round'
    const twig = (x0, y0, x1, y1, len, step) => {
      const l = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / l, uy = (y1 - y0) / l
      g.strokeStyle = '#4b3a26'; g.lineWidth = 3
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke()
      for (let s = 0; s < l; s += step) for (const side of [-1, 1]) {
        const k = len * (1 - .6 * s / l) * (.75 + rnd() * .5), a = .62 + rnd() * .5
        const dx = ux * Math.cos(a) - side * uy * Math.sin(a), dy = uy * Math.cos(a) + side * ux * Math.sin(a)
        const t = rnd()
        g.strokeStyle = `rgb(${46 + t * 34},${78 + t * 44},${48 + t * 26})`
        g.lineWidth = 2.6 + rnd() * 1.4
        g.beginPath(); g.moveTo(x0 + ux * s, y0 + uy * s); g.lineTo(x0 + ux * s + dx * k, y0 + uy * s + dy * k); g.stroke()
      }
    }
    for (let i = 0; i < 9; i++) for (const side of [-1, 1]) {
      const y = h - 26 - i * 50, reach = (1 - i / 10.5) * 108 + 8
      twig(w / 2, y, w / 2 + side * reach, y - reach * .72, 25, 3.2)
    }
    twig(w / 2, h, w / 2, 14, 30, 3)
  })
}

// 窗：暖光、窗帘剪影、窗棂。四格图集，每扇窗随机取一格。
export function windows() {
  const rnd = random(41)
  return canvasTexture(512, 512, (g, w) => {
    const s = w / 2
    for (let i = 0; i < 4; i++) {
      g.save()
      g.translate(i % 2 * s, Math.floor(i / 2) * s)
      g.beginPath(); g.rect(0, 0, s, s); g.clip()
      const light = g.createRadialGradient(s * (.35 + rnd() * .3), s * .42, 8, s / 2, s / 2, s * .8)
      light.addColorStop(0, '#ffe9b8'); light.addColorStop(.4, '#ffbe63'); light.addColorStop(1, '#b4591a')
      g.fillStyle = light; g.fillRect(0, 0, s, s)
      g.fillStyle = 'rgba(112,44,10,.5)'
      if (i === 0) { g.fillRect(s * .56, s * .58, s * .3, s * .42); g.beginPath(); g.arc(s * .71, s * .5, s * .1, 0, 7); g.fill() }
      if (i === 1) { g.beginPath(); g.moveTo(s * .5, s * .2); g.lineTo(s * .76, s); g.lineTo(s * .24, s); g.fill() }
      if (i === 2) for (let k = 0; k < 5; k++) g.fillRect(s * (.18 + k * .14), s * (.6 - rnd() * .08), s * .08, s * .4)
      for (const side of [0, 1]) {
        const c = g.createLinearGradient(side ? s : 0, 0, side ? s * .66 : s * .34, 0)
        c.addColorStop(0, 'rgba(150,52,20,.86)'); c.addColorStop(.75, 'rgba(190,84,34,.55)'); c.addColorStop(1, 'rgba(190,84,34,0)')
        g.fillStyle = c; g.fillRect(side ? s * .62 : 0, 0, s * .38, s)
      }
      g.fillStyle = '#241208'
      g.fillRect(s / 2 - 5, 0, 10, s); g.fillRect(0, s * .36, s, 9); g.fillRect(0, s * .69, s, 7)
      g.restore()
    }
  })
}
