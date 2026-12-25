import { cardURL, defaultCard, glyphs, limits, localOnly, parseCard } from './card.js'
import { paintSign } from './sign.js'
import { spots } from './plan.js'

const $ = id => document.getElementById(id)
const coarse = matchMedia('(pointer: coarse)').matches
const modal = $('paper')
const params = new URLSearchParams(location.search)
let card = parseCard(location.search)
const unreadable = !card && (params.has('to') || params.has('msg'))
let scene
let place = card ? 1 : 0
let postcard = card
let loading = false, imageLink

function toast(text) {
  const el = $('notice')
  el.textContent = text
  el.classList.toggle('visible', !!text)
  clearTimeout(toast.timer)
  if (text) toast.timer = setTimeout(() => el.classList.remove('visible'), 3000)
}

function download(blob, filename) {
  const link = $('save-link')
  if (imageLink) URL.revokeObjectURL(imageLink)
  imageLink = link.href = URL.createObjectURL(blob)
  link.download = filename
  $('preview-image').src = link.href
  if (coarse) openModal('save-image', '保存圖片')
  else link.click()
}

async function savePhoto() {
  let picture
  if (scene) picture = scene.photo(false)
  else {
    const view = $('view')
    picture = document.createElement('canvas')
    picture.width = view.width
    picture.height = view.height
    picture.getContext('2d').drawImage($('still-sign'), (view.width - $('still-sign').width) / 2, (view.height - $('still-sign').height) / 2)
  }
  download(await new Promise(r => picture.toBlob(r, 'image/png')), '雪夜來信.png')
}

function placeTo(index) {
  place = (index + spots.length) % spots.length
  $('place').firstElementChild.nextElementSibling.textContent = spots[place].name
  for (const el of $('places').children) el.setAttribute('aria-current', String(+el.dataset.place === place))
  scene?.visit(place)
  menu(false)
}

function menu(open) {
  $('places').hidden = !open
  $('place').setAttribute('aria-expanded', String(open))
}

for (const i of spots.keys()) {
  const b = document.createElement('button')
  b.textContent = spots[i].name
  b.dataset.place = String(i)
  b.addEventListener('click', () => placeTo(i))
  $('places').append(b)
}
placeTo(place)

$('place').addEventListener('click', () => menu($('places').hidden))
$('prev-place').addEventListener('click', () => placeTo(place - 1))
$('next-place').addEventListener('click', () => placeTo(place + 1))
document.addEventListener('click', e => {
  if (!e.target.closest('nav')) menu(false)
})

$('audio').addEventListener('click', async () => {
  if (!scene) {
    toast('暫時不能播放聲音')
    return
  }
  try {
    const on = await scene.audio()
    $('audio').setAttribute('aria-pressed', String(on))
    $('audio').setAttribute('aria-label', on ? '關閉聲音' : '開啟聲音')
    $('audio').title = on ? '關閉聲音' : '開啟聲音'
    $('audio').firstElementChild.firstElementChild.setAttribute('href', on ? '#sound-on' : '#sound-off')
    toast(on ? '走近壁爐，火會更響' : '已靜音')
  } catch { toast('聲音沒開成，稍後再點一下') }
})
$('shoot').addEventListener('click', savePhoto)
$('full').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch { toast('此瀏覽器不支持全屏') }
})
document.addEventListener('fullscreenchange', () => {
  $('full').firstElementChild.firstElementChild.setAttribute('href', document.fullscreenElement ? '#shrink' : '#expand')
  $('full').title = document.fullscreenElement ? '退出全屏 (F)' : '全屏 (F)'
})
$('guide').addEventListener('click', () => openModal('guide-text', '漫步指南'))
$('restore').addEventListener('click', () => setHud(true))

function setHud(on) {
  $('hud').hidden = !on
  if (on) $('hud').removeAttribute('inert')
  else $('hud').setAttribute('inert', '')
  $('restore').hidden = on
  toast(on ? '' : '已隱藏界面')
}

$('compose').addEventListener('click', () => write())
for (const id of ['reply', 'edit']) $(id).addEventListener('click', () => {
  modal.close()
  write(postcard)
})

function count(id) {
  const el = $(id), max = limits[id]
  el.addEventListener('input', () => {
    el.dataset.cut = '0'
    const items = glyphs(el.value)
    if (items.length > max) {
      el.value = items.slice(0, max).join('')
      el.dataset.cut = '1'
    }
    paintCount(id)
  })
}
function paintCount(id) {
  const n = glyphs($(id).value).length
  $('count-' + id).textContent = `${n}/${limits[id]}`
  $('count-' + id).classList.toggle('over', $(id).dataset.cut === '1')
}
count('to')
count('msg')

const wishes = [
  '願今夜，有人為你留一盞燈。',
  '聖誕快樂。明年見第一場雪。',
  '把平安夜藏進這棵樹里，等你來拆。',
  '雪下得再大，也想和你走過這個廣場。',
  '願你路過的每個冬天，都有燈火。'
]
$('suggest').addEventListener('click', () => {
  const current = $('msg').value
  $('msg').value = wishes[(wishes.indexOf(current) + 1) % wishes.length]
  $('msg').dataset.cut = '0'
  paintCount('msg')
})

function write(preset) {
  const source = preset || postcard || defaultCard
  $('to').value = preset || postcard ? source.to : ''
  $('msg').value = source.msg
  $('to').dataset.cut = $('msg').dataset.cut = '0'
  paintCount('to')
  paintCount('msg')
  openModal('editor', '寫一張賀卡')
}

function openModal(id, title) {
  scene?.stop()
  $('feedback').textContent = ''
  for (const el of modal.querySelectorAll(':scope > div, form')) {
    el.hidden = el.id !== id
  }
  $('heading').textContent = title
  if (!modal.open) modal.showModal()
  $('heading').focus()
}

modal.querySelectorAll('.close').forEach(el => el.addEventListener('click', () => modal.close()))
modal.addEventListener('close', () => scene?.stop())
modal.addEventListener('click', e => {
  if (e.target === modal) modal.close()
})

$('editor').addEventListener('submit', e => {
  e.preventDefault()
  postcard = { to: $('to').value.trim() || defaultCard.to, msg: $('msg').value.trim() || defaultCard.msg }
  const href = cardURL(location.href, postcard)
  $('url').value = href
  $('share-text').textContent = `給${postcard.to}的賀卡已經掛到雪夜小鎮的樹下。`
  $('local-note').hidden = !localOnly(href)
  $('native').hidden = !(navigator.share && !localOnly(href))
  scene?.write(postcard)
  card = postcard
  placeTo(1)
  if (scene) history.replaceState(null, '', href)
  openModal('sent', '賀卡已寫好')
})

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch { /* embedded browsers sometimes refuse clipboard */ }
  }
  const box = document.createElement('textarea')
  box.value = text
  box.setAttribute('readonly', '')
  box.style.cssText = 'position:fixed;left:-9999px'
  document.body.append(box)
  box.select()
  const ok = document.execCommand('copy')
  box.remove()
  return ok
}

$('copy-link').addEventListener('click', async () => {
  const ok = await copyText($('url').value)
  $('feedback').textContent = ok
    ? (localOnly($('url').value) ? '已復制本機地址。發布到公網後才能轉給朋友。' : '鏈接已復制。發給對方就能打開。')
    : '復制失敗，請長按鏈接復制。'
})
$('url').addEventListener('focus', e => e.target.select())

$('native').addEventListener('click', async () => {
  try {
    await navigator.share({
      title: `給${postcard.to}的雪夜來信`,
      text: postcard.msg,
      url: cardURL(location.href, postcard)
    })
  } catch (err) {
    if (err.name !== 'AbortError') $('feedback').textContent = '系統分享沒成功，可以用復制鏈接。'
  }
})

async function saveCard() {
  if (!postcard) return
  if (!scene) {
    $('feedback').textContent = '場景未就緒，稍後再試。'
    return
  }
  $('feedback').textContent = '正在繪制賀卡…'
  try {
    const { poster } = await import('./poster.js')
    const art = await poster(scene.photo(true), postcard, cardURL(location.href, postcard))
    download(await new Promise(r => art.toBlob(r, 'image/png')), `給${postcard.to}的賀卡.png`)
    $('feedback').textContent = coarse ? '賀卡已畫好。若未自動保存，請長按圖片。' : '賀卡已保存。'
  } catch {
    $('feedback').textContent = '賀卡繪制失敗，請再試一次。'
  }
}
document.querySelectorAll('.save-card').forEach(el => el.addEventListener('click', saveCard))

function letter() {
  if (!card) {
    write()
    return
  }
  $('letter-text').textContent = card.msg
  openModal('letter', `給 ${card.to}`)
}

function onTap(id) {
  if (!id) return
  if (id === 'mail') write(card)
  else if (id === 'card') letter()
  else if (id === 'tree') {
    scene.ring()
    toast('鈴響了。樹下有一封信。')
  } else if (id === 'fire') toast('壁爐還暖著。開聲音能聽見柴火。')
}

window.addEventListener('keydown', e => {
  if (modal.open || e.metaKey || e.ctrlKey || e.altKey || e.target.matches('input,textarea')) return
  if (e.code === 'KeyH') setHud($('hud').hidden)
  else if (e.code === 'KeyP') savePhoto()
  else if (e.code === 'KeyF') $('full').click()
  else if (e.code === 'Escape') {
    menu(false)
    document.exitPointerLock?.()
  }
})

async function boot() {
  if (loading) return
  loading = true
  try {
    const { startScene } = await import('./scene.js')
    scene = await startScene($('view'), {
      card,
      joystick: $('joystick'),
      enabled: () => document.body.dataset.ready === 'true' && !modal.open && document.visibilityState === 'visible',
      onTap
    })
    if (!scene) {
      document.body.dataset.ready = 'true'
      $('loading').hidden = true
      $('hud').hidden = true
      return
    }
    document.body.dataset.ready = 'true'
    $('hud').removeAttribute('inert')
    $('loading').hidden = true
    if (unreadable) toast('鏈接里的名字讀不出來，先看小鎮。')
    if (card) {
      toast(`給 ${card.to} 的信就在樹下`)
      if (!params.has('review')) setTimeout(letter, 700)
    }
  } catch (err) {
    console.error(err)
    document.body.classList.add('fallback')
    $('view').hidden = true
    $('still').hidden = false
    paintSign($('still-sign').getContext('2d'), card || defaultCard)
    $('hud').removeAttribute('inert')
    document.body.dataset.ready = 'true'
    $('still').querySelector('p').textContent = String(err.message).includes('WebGL')
      ? '這台設備不支持三維畫面，改用靜態賀卡'
      : '三維場景加載失敗，改用靜態賀卡'
    if (card) setTimeout(letter, 400)
  } finally {
    $('loading').hidden = true
  }
}

boot()
