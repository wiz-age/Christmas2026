import qrcode from 'qrcode-generator'
import { LIMITS, cardLink, readCard, wrap } from './card.js'
import { TREE, viewpoints } from './layout.js'

const $ = id => document.getElementById(id)
const POSTER = { x: 0, z: 13.2, y: 1.5, yaw: 0, pitch: .2, fov: 62 }

export function hud({ card, mobile, walk, sound, light, snapshot, repaint, state, review }) {
  let entered = false, hintTimer = 0, asked = false
  // 用户输入一律走 textContent / canvas，不拼 HTML。
  if (card.personal) {
    document.title = card.to ? `${card.to}，你有一张能走进去的圣诞贺卡` : '你有一张能走进去的圣诞贺卡'
    if (card.to) { $('boot-to').hidden = false; $('boot-to').textContent = '圣诞快乐'; $('boot-title').textContent = card.to }
    $('boot-text').textContent = `${card.from || '老金'}在雪夜小镇给你留了一张贺卡，挂在圣诞树下。`
  }
  function hint(text, seconds = 4) {
    clearTimeout(hintTimer)
    $('hint').textContent = text
    $('hint').classList.add('on')
    hintTimer = setTimeout(() => $('hint').classList.remove('on'), seconds * 1000)
  }
  viewpoints.forEach((v, i) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: v.name })
    b.addEventListener('click', () => { walk.setView(i); $('scene').focus({ preventScroll: true }) })
    $('views').append(b)
  })
  const setSound = on => { $('sound').setAttribute('aria-pressed', String(on)); $('sound').textContent = on ? '声音开' : '声音关' }
  setSound(false)
  $('sound').addEventListener('click', async () => setSound(await sound.toggle()))

  $('enter').addEventListener('click', async () => {
    if (entered) return
    entered = true
    $('boot').classList.add('gone')
    $('hud').inert = false
    $('hud').classList.add('on')
    $('scene').focus({ preventScroll: true })
    // 声音必须在用户手势里启动，放在进门这一下最自然。
    sound.toggle(true).then(setSound, () => {})
    walk.walkTo(0, 12.6, .15)
    hint(mobile ? '左下角拖动行走，其他地方拖动环顾' : 'W A S D 行走，按住拖动环顾，1 到 4 切换地点', 7)
  })
  const ignite = () => { if (light()) { asked = true; $('light').hidden = true; $('hint').classList.remove('on') } }
  $('light').addEventListener('click', ignite)

  const typing = () => /INPUT|TEXTAREA/.test(document.activeElement?.tagName ?? '')
  addEventListener('keydown', e => {
    if (!entered || typing() || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return
    if (/^Digit[1-4]$/.test(e.code)) walk.setView(Number(e.code[5]) - 1)
    if (e.code === 'KeyE') ignite()
    if (e.code === 'KeyM') $('sound').click()
    if (e.code === 'KeyP') $('photo').click()
    if (e.code === 'KeyH') $('hud').classList.toggle('on')
  })

  function show(canvas, title, note, name) {
    const url = canvas.toDataURL('image/jpeg', .92)
    $('result-title').textContent = title
    $('result-image').src = url
    $('result-text').textContent = note
    $('download').href = url
    $('download').download = name
    // 微信内置浏览器不支持下载，长按图片才是可靠的保存方式。
    $('download').hidden = mobile
    $('download').style.display = mobile ? 'none' : ''
    $('compose').close()
    $('result').showModal()
  }
  const save = mobile ? '长按图片保存到相册，再发给朋友。' : '点下面的按钮保存。'
  $('photo').addEventListener('click', () => {
    const c = $('scene')
    show(snapshot(c.width, c.height), '雪夜小镇', save, '雪夜小镇.jpg')
  })

  const fields = Object.keys(LIMITS)
  const draft = () => readCard('?' + new URLSearchParams(fields.map(k => [k, $(`f-${k}`).value])))
  const link = () => cardLink(location.href, Object.fromEntries(fields.map(k => [k, $(`f-${k}`).value])))
  $('write').addEventListener('click', () => {
    if (document.pointerLockElement) document.exitPointerLock()
    // 给弹窗让位：桌面把灯牌挪到左边，手机把灯牌抬到上半屏。
    walk.setView(innerWidth > 760 ? { x: .6, z: 11.6, yaw: -.3, pitch: .06 } : { x: 0, z: 11.8, yaw: 0, pitch: -.3 })
    $('compose').showModal()
    repaint(draft())
  })
  // 一边打字，身后的灯牌一边跟着变。
  $('compose').addEventListener('input', () => { repaint(draft()); $('copy').textContent = '复制贺卡链接' })
  $('compose').addEventListener('close', () => { if (!$('result').open) repaint(card) })
  $('result').addEventListener('close', () => repaint(card))
  $('copy').addEventListener('click', async () => {
    const text = link()
    let ok = false
    try { await navigator.clipboard.writeText(text); ok = true } catch {
      const area = Object.assign(document.createElement('textarea'), { value: text, readOnly: true })
      area.style.cssText = 'position:fixed;opacity:0'
      $('compose').append(area)
      area.select()
      area.setSelectionRange(0, text.length)
      ok = document.execCommand('copy')
      area.remove()
    }
    $('copy').textContent = ok ? '已复制，去发给 TA' : '复制失败，请用贺卡图'
  })
  $('poster').addEventListener('click', () => show(poster(draft(), link()), '贺卡图', `${save}对方扫码就能走进这张贺卡。`, '雪夜小镇贺卡.jpg'))

  function poster(data, url) {
    const W = 1080, H = 1660, top = 1300
    repaint(data)
    const view = snapshot(W, top, POSTER)
    const c = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d')
    g.fillStyle = '#0a1120'
    g.fillRect(0, 0, W, H)
    g.drawImage(view, 0, 0)
    const shade = g.createLinearGradient(0, top - 220, 0, top)
    shade.addColorStop(0, 'rgba(10,17,32,0)'); shade.addColorStop(1, '#0a1120')
    g.fillStyle = shade
    g.fillRect(0, top - 220, W, 221)
    const qr = qrcode(0, 'L')
    qr.addData(url, 'Byte')
    qr.make()
    const n = qr.getModuleCount(), box = 300, cell = Math.floor((box - 24) / n), pad = Math.round((box - cell * n) / 2), qx = W - 64 - box, qy = top + 8
    g.fillStyle = '#fff'
    g.fillRect(qx, qy, box, box)
    g.fillStyle = '#0a1120'
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) g.fillRect(qx + pad + x * cell, qy + pad + y * cell, cell, cell)
    const font = (w, s) => `${w} ${s}px "PingFang SC","HarmonyOS Sans SC","Microsoft YaHei",sans-serif`
    g.textBaseline = 'top'
    g.fillStyle = '#ffb648'
    let size = 60
    const head = data.to ? `${data.to}，圣诞快乐` : '圣诞快乐'
    do g.font = font(600, size -= 2); while (g.measureText(head).width > 590 && size > 30)
    g.fillText(head, 64, top + 12)
    g.fillStyle = '#fff3df'
    g.font = font(400, 34)
    const lines = wrap(data.msg, 590, s => g.measureText(s).width).slice(0, 4)
    lines.forEach((line, i) => g.fillText(line, 64, top + 96 + i * 48))
    g.fillStyle = 'rgba(255,243,223,.72)'
    g.font = font(400, 28)
    g.fillText(`${(data.from || '老金') + ' · '}扫码走进这座雪夜小镇`, 64, top + 284)
    return c
  }

  let phase = ''
  function update() {
    if (!entered) return
    const { level } = state(), near = Math.hypot(walk.player.x - TREE.x, walk.player.z - TREE.z) < 14.5
    const next = level >= 1 ? 'write' : level === 0 && near && !asked ? 'light' : ''
    if (next === phase) return
    phase = next
    $('light').hidden = next !== 'light'
    $('write').hidden = next !== 'write'
    if (next === 'write') hint(card.personal ? '灯牌上是写给你的话，壁炉上还挂着一张纸质的' : '壁炉边和豆豆那里也去看看', 6)
  }
  function ready() {
    $('enter').disabled = false
    $('enter').textContent = card.personal ? '推门进去' : '走进雪夜'
    if (review) { $('boot').style.display = 'none' }
  }
  return { ready, update, poster, hint }
}
