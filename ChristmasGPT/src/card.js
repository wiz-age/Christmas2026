export const limits = { to: 12, msg: 36 }
export const defaultCard = { to: '親愛的朋友', msg: '願今夜，有人為你留一盞燈。' }

const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh', { granularity: 'grapheme' }) : null
export function glyphs(text) {
  return segmenter ? Array.from(segmenter.segment(text), part => part.segment) : Array.from(text)
}

// Links are untrusted plain text, including when somebody types their own URL.
function clean(value, max) {
  const text = String(value || '').slice(0, 768).normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/gu, ' ').trim()
  return glyphs(text).filter(c => c.length <= 32).slice(0, max).join('')
}

export function parseCard(search) {
  const params = new URLSearchParams(search)
  const to = clean(params.get('to'), limits.to)
  const msg = clean(params.get('msg'), limits.msg)
  return to || msg ? { to: to || defaultCard.to, msg: msg || defaultCard.msg } : null
}

export function cardURL(base, card) {
  const url = new URL(base)
  url.hash = ''
  url.search = ''
  for (const key of ['to', 'msg']) url.searchParams.set(key, clean(card[key], limits[key]) || defaultCard[key])
  return url.href
}

export function localOnly(href) {
  const host = new URL(href).hostname
  return /^(localhost|127\..*|0\.0\.0\.0|\[::1\])$/.test(host) || host.endsWith('.local')
}

export function lines(text, perLine = 13) {
  const items = glyphs(text)
  const count = Math.ceil(items.length / perLine)
  const result = []
  for (let i = count; i > 0; i--) {
    let n = Math.ceil(items.length / i)
    // Avoid stranding punctuation on the following line.
    if (n < perLine && /^[，！。、；：,!?？…]$/.test(items[n])) n++
    result.push(items.splice(0, n).join(''))
  }
  return result
}
