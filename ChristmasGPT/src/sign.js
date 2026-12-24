import * as THREE from 'three'
import { Batch, random } from './batch.js'
import { board } from './plan.js'
import { lines } from './card.js'

export function loadLettering() {
  return Promise.all([
    document.fonts.load('600 30px Post', '雪夜来信'),
    document.fonts.load('80px Brush', '圣诞快乐'),
    document.fonts.load('120px Pinyon', 'Merry Christmas')
  ])
}

function star(ctx, x, y, size) {
  ctx.beginPath()
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI * i / 4
    const r = i % 2 ? 0.22 * size : size
    ctx.lineTo(x + Math.cos(a)*r*.74, y + Math.sin(a)*r)
  }
  ctx.fill()
}

export function paintSign(ctx, card) {
  const { width: w, height: h } = ctx.canvas
  const mid = w / 2
  const bg = ctx.createRadialGradient(mid, h*.47, 0, mid, h*.5, mid*1.1)
  bg.addColorStop(0, '#872a21')
  bg.addColorStop(.65, '#66191a')
  bg.addColorStop(1, '#330f19')
  ctx.save()
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)
  const rng = random(212)
  for (let i = 0; i < 840; i++) {
    ctx.fillStyle = `rgba(26, 6, 2, ${rng()*.13})`
    ctx.fillRect(rng()*w, rng()*h, rng()*w*.47, 1+rng()*3)
  }
  for (const inset of [21, 36]) {
    ctx.strokeStyle = '#da994d'
    ctx.lineWidth = inset === 21 ? 8 : 2
    ctx.beginPath()
    ctx.roundRect(inset, inset, w-2*inset, h-2*inset, 32)
    ctx.stroke()
  }
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.fillStyle = '#ffe299'
  ctx.shadowColor = '#ffa83d'
  ctx.shadowBlur = 14
  for (const k of [-1, 1]) {
    for (const j of [-1, 1]) {
      star(ctx, mid+k*(mid-104), h/2+j*(h/2-101), 37)
      star(ctx, mid+k*(mid-158), h/2+j*(h/2-82), 15)
    }
  }
  if (card) {
    const message = lines(card.msg, 12)
    const nameY = message.length === 3 ? 149 : 188
    ctx.font = '118px Brush, "Kaiti SC", STKaiti, Post, serif'
    ctx.fillText(`给 ${card.to}`, mid, nameY, w - 357)
    ctx.strokeStyle = '#daa052'
    ctx.lineWidth = 3.1
    ctx.beginPath()
    for (const k of [-1, 1]) {
      ctx.moveTo(mid+k*48, nameY+99)
      ctx.lineTo(mid+k*385, nameY+99)
    }
    ctx.stroke()
    star(ctx, mid, nameY+99, 21)
    ctx.font = `600 ${message.length === 1 ? 100 : 86}px Post, "Songti SC", serif`
    ctx.fillStyle = '#ffedbc'
    message.forEach((line, i) => {
      ctx.fillText(line, mid, (h + nameY+82)/2+(i-(message.length-1)/2)*106, w-218)
    })
  } else {
    ctx.font = '205px Pinyon, cursive'
    ctx.fillStyle = '#ffe8aa'
    ctx.shadowBlur = 23
    ctx.lineWidth = 3
    ctx.strokeStyle = '#ffda85'
    ctx.strokeText('Merry Christmas', mid-21, 286, w-196)
    ctx.fillText('Merry Christmas', mid-21, 286, w-196)
    ctx.font = '600 83px Post, serif'
    ctx.fillStyle = '#ffdf99'
    ctx.fillText('圣  诞  快  乐', mid, 505)
    for (const k of [-1, 1]) {
      star(ctx, mid+k*318, 505, 25)
      ctx.fillRect(mid+k*382-(k < 0 ? 118 : 0),503,118,3)
    }
  }
  ctx.restore()
}

export function sign(m, glows, card) {
  const { w, h, y, z } = board
  const b = new Batch(), rng = random(25)
  for (const side of [-1, 1]) {
    const x = side*w*.446
    b.box(m.timber, 0x713114, [x,.83,z-.086], [.133,1.87,.127])
    b.box(m.brass, 0xe6a349, [x,.47,z-.086], [.158,.063,.158])
    b.ball(m.brass, 0xe6a349, [x,1.805,z-.086], [.096,.106,.096])
  }
  b.box(m.timber, 0x552521, [0,y,z-.037], [w+.158,h+.136,.122])
  b.box(m.brass, 0xe4a450, [0,y,z+.017], [w+.05,h+.047,.036])
  b.box(m.timber, 0x682d1b, [0,y+h*.5+.066,z], [w+.228,.082,.223])
  for (let i = 0; i < 29; i++) {
    const x = (i/28-.5)*(w+.045)
    const r = .023 + rng()*.063
    b.ball(m.snow, 0xfffcf9, [x,y+h*.5+.111,z], [.118,r,.12+r*.45])
    if (i%4 === 0) {
      const p = [x,y+h*.5+.039,z+.12]
      b.ball(m.light, [5.4,2.3,.4], p, [.024,.025,.023], 6, 4)
      glows.push([...p, 0xffbd59, .29,.87])
    }
  }
  const root = b.finish()
  const canvas = document.createElement('canvas')
  canvas.width = 1440
  canvas.height = 684
  const ctx = canvas.getContext('2d')
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  const material = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1.55,1.34,1.02) })
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material)
  face.position.set(0, y, z+.038)
  root.add(face)
  function write(value) {
    paintSign(ctx, value)
    map.needsUpdate = true
  }
  write(card)
  return { root, face, write }
}
