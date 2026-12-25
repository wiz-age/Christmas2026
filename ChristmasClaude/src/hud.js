import qrcode from 'qrcode-generator'
import { LIMITS, cardLink, readCard, wrap } from './card.js'
import { TREE, viewpoints } from './layout.js'

const $ = id => document.getElementById(id)
const POSTER = { x: 0, z: 13.2, y: 1.5, yaw: 0, pitch: .2, fov: 62 }

export function hud({ card, mobile, walk, sound, light, snapshot, repaint, state, review }) {
  let entered = false, hintTimer = 0, asked = false
  // 用戶輸入一律走 textContent / canvas，不拼 HTML。
  if (card.personal) {
    document.title = card.to ? `${card.to}，你有一張能走進去的聖誕賀卡` : '你有一張能走進去的聖誕賀卡'
    if (card.to) { $('boot-to').hidden = false; $('boot-to').textContent = '聖誕快樂'; $('boot-title').textContent = card.to }
    $('boot-text').textContent = `${card.from || '老金'}在雪夜小鎮給你留了一張賀卡，掛在聖誕樹下。`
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
  const setSound = on => { $('sound').setAttribute('aria-pressed', String(on)); $('sound').textContent = on ? '聲音開' : '聲音關' }
  setSound(false)
  $('sound').addEventListener('click', async () => setSound(await sound.toggle()))

  $('enter').addEventListener('click', async () => {
    if (entered) return
    entered = true
    $('boot').classList.add('gone')
    $('hud').inert = false
    $('hud').classList.add('on')
    $('scene').focus({ preventScroll: true })
    // 聲音必須在用戶手勢里啟動，放在進門這一下最自然。
    sound.toggle(true).then(setSound, () => {})
    walk.walkTo(0, 12.6, .15)
    hint(mobile ? '左下角拖動行走，其他地方拖動環顧' : 'W A S D 行走，按住拖動環顧，1 到 4 切換地點', 7)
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
    // 微信內置瀏覽器不支持下載，長按圖片才是可靠的保存方式。
    $('download').hidden = mobile
    $('download').style.display = mobile ? 'none' : ''
    $('compose').close()
    $('result').showModal()
  }
  const save = mobile ? '長按圖片保存到相冊，再發給朋友。' : '點下麵的按鈕保存。'
  $('photo').addEventListener('click', () => {
    const c = $('scene')
    show(snapshot(c.width, c.height), '雪夜小鎮', save, '雪夜小鎮.jpg')
  })

  const fields = Object.keys(LIMITS)
  const draft = () => readCard('?' + new URLSearchParams(fields.map(k => [k, $(`f-${k}`).value])))
  const link = () => cardLink(location.href, Object.fromEntries(fields.map(k => [k, $(`f-${k}`).value])))
  $('write').addEventListener('click', () => {
    if (document.pointerLockElement) document.exitPointerLock()
    // 給彈窗讓位：桌面把燈牌挪到左邊，手機把燈牌抬到上半屏。
    walk.setView(innerWidth > 760 ? { x: .6, z: 11.6, yaw: -.3, pitch: .06 } : { x: 0, z: 11.8, yaw: 0, pitch: -.3 })
    $('compose').showModal()
    repaint(draft())
  })
  // 一邊打字，身後的燈牌一邊跟著變。
  $('compose').addEventListener('input', () => { repaint(draft()); $('copy').textContent = '復制賀卡鏈接' })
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
    $('copy').textContent = ok ? '已復制，去發給 TA' : '復制失敗，請用賀卡圖'
  })
  $('poster').addEventListener('click', () => show(poster(draft(), link()), '賀卡圖', `${save}對方掃碼就能走進這張賀卡。`, '雪夜小鎮賀卡.jpg'))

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
    const head = data.to ? `${data.to}，聖誕快樂` : '聖誕快樂'
    do g.font = font(600, size -= 2); while (g.measureText(head).width > 590 && size > 30)
    g.fillText(head, 64, top + 12)
    g.fillStyle = '#fff3df'
    g.font = font(400, 34)
    const lines = wrap(data.msg, 590, s => g.measureText(s).width).slice(0, 4)
    lines.forEach((line, i) => g.fillText(line, 64, top + 96 + i * 48))
    g.fillStyle = 'rgba(255,243,223,.72)'
    g.font = font(400, 28)
    g.fillText(`${(data.from || '老金') + ' · '}掃碼走進這座雪夜小鎮`, 64, top + 284)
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
    if (next === 'write') hint(card.personal ? '燈牌上是寫給你的話，壁爐上還掛著一張紙質的' : '壁爐邊和豆豆那裡也去看看', 6)
  }
  function ready() {
    $('enter').disabled = false
    $('enter').textContent = card.personal ? '推門進去' : '走進雪夜'
    if (review) { $('boot').style.display = 'none' }
  }
  return { ready, update, poster, hint }
}
