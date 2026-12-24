import * as T from 'three'
import { SIGN, ground } from './layout.js'
import { wrap } from './card.js'

// 收信人名字可能是任何汉字，不能指望子集字体，直接用系统中文字体栈。
const SANS = '"PingFang SC","HarmonyOS Sans SC","MiSans","Microsoft YaHei","Noto Sans CJK SC","Noto Sans SC",sans-serif'
const SERIF = '"Songti SC","STSong","Noto Serif CJK SC","Source Han Serif SC","SimSun",serif'

function surface(w, h) {
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h })
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 8
  return { canvas, texture, g: canvas.getContext('2d') }
}
// 在给定的框里找到最大的可用字号，最多 rows 行。
function fit(g, text, width, height, rows, max, min, font) {
  for (let size = max; size >= min; size -= 2) {
    g.font = font(size)
    const lines = wrap(text, width, s => g.measureText(s).width)
    if (lines.length <= rows && lines.length * size * 1.34 <= height) return { size, lines }
  }
  g.font = font(min)
  return { size: min, lines: wrap(text, width, s => g.measureText(s).width).slice(0, rows) }
}

export function lightSign() {
  const W = 1640, H = 700, { canvas, texture, g } = surface(W, H)
  const material = new T.MeshBasicMaterial({ map: texture, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })
  const mesh = new T.Mesh(new T.PlaneGeometry(SIGN.w - .02, SIGN.h - .02), material)
  mesh.position.set(SIGN.x, ground(SIGN.x, SIGN.z) + SIGN.y, SIGN.z + .035)
  const neon = (text, x, y, color, blur) => {
    g.shadowColor = color
    g.fillStyle = color
    g.shadowBlur = blur
    g.fillText(text, x, y)
    g.shadowBlur = blur * .3
    g.fillStyle = '#fff6e6'
    g.globalAlpha = .72
    g.fillText(text, x, y)
    g.globalAlpha = 1
  }
  function draw(card) {
    g.shadowBlur = 0
    g.fillStyle = '#000'
    g.fillRect(0, 0, W, H)
    const wash = g.createRadialGradient(W / 2, H * .5, 60, W / 2, H * .5, W * .6)
    wash.addColorStop(0, '#2c1606'); wash.addColorStop(1, '#0c0502')
    g.fillStyle = wash
    g.fillRect(0, 0, W, H)
    for (let i = 0; i < 74; i++) {
      const p = i / 74 * 2 * (W + H - 128)
      const w = W - 64, h = H - 64
      const [x, y] = p < w ? [32 + p, 32] : p < w + h ? [W - 32, 32 + p - w] : p < 2 * w + h ? [W - 32 - (p - w - h), H - 32] : [32, H - 32 - (p - 2 * w - h)]
      const c = ['#ffb84d', '#ff4a36', '#ffb84d', '#47d67f'][i % 4]
      g.shadowColor = c; g.shadowBlur = 24; g.fillStyle = c
      g.beginPath(); g.arc(x, y, 8.5, 0, 7); g.fill()
    }
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const head = card.to ? `致 ${card.to}` : '圣诞快乐'
    const title = fit(g, head, W - 260, 190, 1, 150, 60, s => `600 ${s}px ${SANS}`)
    neon(title.lines[0], W / 2, 168, '#ff9a2e', 26)
    const sender = card.from || '老金'
    const body = fit(g, card.msg, W - 250, 270, 3, 104, 46, s => `500 ${s}px ${SANS}`)
    const mid = 390
    body.lines.forEach((line, i) => neon(line, W / 2, mid + (i - (body.lines.length - 1) / 2) * body.size * 1.34, '#ffd08a', 15))
    g.textAlign = 'right'
    g.font = `500 60px ${SANS}`
    neon(`—— ${sender}`, W - 120, H - 104, '#ff7a55', 16)
    texture.needsUpdate = true
  }
  return { mesh, draw, canvas, update: level => material.color.setScalar(.14 + 1.16 * level) }
}

export function paperCard() {
  const W = 1200, H = 800, { canvas, texture, g } = surface(W, H)
  const material = new T.MeshBasicMaterial({ map: texture })
  const mesh = new T.Mesh(new T.PlaneGeometry(1.5, 1), material)
  function draw(card) {
    const paper = g.createRadialGradient(W / 2, H / 2, 80, W / 2, H / 2, W * .66)
    paper.addColorStop(0, '#fff3dc'); paper.addColorStop(1, '#e3c08c')
    g.fillStyle = paper
    g.fillRect(0, 0, W, H)
    g.strokeStyle = '#a8322a'; g.lineWidth = 7; g.strokeRect(34, 34, W - 68, H - 68)
    g.strokeStyle = '#2f5b3c'; g.lineWidth = 3; g.strokeRect(50, 50, W - 100, H - 100)
    for (const [x, y] of [[50, 50], [W - 50, 50], [50, H - 50], [W - 50, H - 50]]) {
      g.fillStyle = '#2f5b3c'
      for (let k = 0; k < 6; k++) { g.beginPath(); g.ellipse(x + Math.cos(k * 1.05) * 26, y + Math.sin(k * 1.05) * 26, 24, 9, k * 1.05, 0, 7); g.fill() }
      g.fillStyle = '#b3261f'
      for (const [a, b] of [[-7, -4], [8, -2], [0, 9]]) { g.beginPath(); g.arc(x + a, y + b, 8, 0, 7); g.fill() }
    }
    g.fillStyle = '#7d1f18'
    g.textBaseline = 'middle'
    g.textAlign = 'left'
    const head = fit(g, card.to ? `亲爱的${card.to}：` : '亲爱的朋友：', W - 260, 120, 1, 84, 44, s => `700 ${s}px ${SERIF}`)
    g.fillText(head.lines[0], 128, 176)
    g.fillStyle = '#3a2317'
    g.textAlign = 'center'
    const body = fit(g, card.msg, W - 250, 330, 4, 86, 44, s => `500 ${s}px ${SERIF}`)
    body.lines.forEach((line, i) => g.fillText(line, W / 2, 410 + (i - (body.lines.length - 1) / 2) * body.size * 1.36))
    g.fillStyle = '#7d1f18'
    g.textAlign = 'right'
    g.font = `600 56px ${SERIF}`
    g.fillText(card.from ? `${card.from}` : '老金', W - 128, H - 178)
    g.font = `400 38px ${SERIF}`
    g.fillText('2026 · 圣诞夜', W - 128, H - 116)
    texture.needsUpdate = true
  }
  return { mesh, draw, canvas, update: fire => material.color.setRGB(.5 + .16 * fire, .36 + .11 * fire, .23 + .06 * fire) }
}
