import { lines, localOnly } from './card.js'

// The photo button gives the raw camera image. This is the separately typeset,
// portrait version for a chat or a Moments post.
export async function poster(shot, card, href) {
  const out = document.createElement('canvas')
  out.width = 1080
  out.height = 1740
  const ctx = out.getContext('2d')
  ctx.fillStyle = '#fff8e7'
  ctx.fillRect(0,0,1080,1740)
  const scale = Math.max(1080/shot.width,1160/shot.height)
  ctx.save()
  ctx.beginPath()
  ctx.rect(0,0,1080,1160)
  ctx.clip()
  ctx.drawImage(shot,(1080-shot.width*scale)/2,(1160-shot.height*scale)/2,shot.width*scale,shot.height*scale)
  ctx.restore()
  for (let x = -30; x < 1110; x += 40) {
    ctx.fillStyle = (x+30)%80 ? '#243d61' : '#b12a33'
    ctx.beginPath()
    ctx.moveTo(x,1160)
    ctx.lineTo(x+23,1160)
    ctx.lineTo(x+14,1173)
    ctx.lineTo(x-9,1173)
    ctx.fill()
  }
  ctx.fillStyle = '#a6252b'
  ctx.font = '600 52px Post, "Songti SC", serif'
  ctx.fillText(`给 ${card.to}`, 72,1277, 906)
  ctx.fillStyle = '#362934'
  ctx.font = '57px Brush, "Kaiti SC", STKaiti, serif'
  lines(card.msg, 12).forEach((text, i) => ctx.fillText(text,74,1375+i*77,925))
  ctx.fillStyle = '#9a2532'
  ctx.font = '76px Pinyon, Brush, "Kaiti SC", STKaiti, cursive'
  ctx.fillText('Merry Christmas · 老金',72,1654)
  ctx.font = '22px Georgia, serif'
  ctx.fillText('S N O W F A L L   P O S T    /    2 5   D E C',76,1701)
  if (!localOnly(href) && new TextEncoder().encode(href).length < 1150) {
    const { default: QR } = await import('qrcode')
    const qr = await QR.toCanvas(href, { width: 188, margin: 3, errorCorrectionLevel: 'M',
      color:{ dark:'#12243d', light:'#fff8e7' } })
    ctx.drawImage(qr,837,1540)
  } else {
    ctx.save()
    ctx.translate(927,1628)
    ctx.rotate(-.25)
    ctx.strokeStyle = '#9a2532'
    ctx.lineWidth = 3
    for (const radius of [79,69]) {
      ctx.beginPath()
      ctx.arc(0,0,radius,0,Math.PI*2)
      ctx.stroke()
    }
    ctx.textAlign = 'center'
    ctx.font = '600 27px Post,serif'
    ctx.fillText('雪夜来信',0,1)
    ctx.font = '19px Georgia,serif'
    ctx.fillText('25 DEC',0,31)
    ctx.restore()
  }
  return out
}
