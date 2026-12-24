// 贺卡全部信息都在 URL 里：没有后端、不存任何人的名字。
export const LIMITS = { to: 14, msg: 60, from: 14 }
export const DEFAULT = { to: '', msg: '愿你今夜有雪可踩，有火可烤，有人可想。', from: '' }

// 控制字符、零宽字符和双向覆盖符会让灯牌错乱或伪装文字，直接去掉。
const HIDDEN = /[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g
export function clean(value, limit) {
  const text = String(value ?? '').replace(/\s+/g, ' ').replace(HIDDEN, '').trim()
  // 按字素截断，避免把 emoji 从中间切开。
  const parts = [...new Intl.Segmenter('zh', { granularity: 'grapheme' }).segment(text)].map(s => s.segment)
  return parts.slice(0, limit).join('')
}
export function readCard(search) {
  const params = new URLSearchParams(search)
  const card = {}
  for (const key of Object.keys(LIMITS)) card[key] = clean(params.get(key), LIMITS[key])
  card.personal = Boolean(card.to || card.msg || card.from)
  card.msg ||= DEFAULT.msg
  return card
}
export function cardLink(base, card) {
  const url = new URL(base)
  url.search = ''
  url.hash = ''
  for (const key of Object.keys(LIMITS)) {
    const value = clean(card[key], LIMITS[key])
    if (value) url.searchParams.set(key, value)
  }
  // URLSearchParams 会把空格写成 +，部分聊天软件转发时会误改，统一成 %20。
  return url.href.replace(/\+/g, '%20')
}
// 给灯牌和贺卡排版：中文按字断行，英文单词尽量不拆。
export function wrap(text, width, measure) {
  const tokens = text.match(/[A-Za-z0-9'’.,!?&-]+|\s|./gu) ?? []
  const lines = ['']
  for (const token of tokens) {
    const last = lines.length - 1
    if (measure(lines[last] + token) <= width) { lines[last] += token; continue }
    // 句末标点不放到下一行行首。
    if (/^[，。！？、；：）》”’…]$/u.test(token)) { lines[last] += token; continue }
    if (measure(token) > width) for (const c of token) {
      if (measure(lines.at(-1) + c) > width) lines.push('')
      lines[lines.length - 1] += c
    }
    else lines.push(token.trimStart())
  }
  return lines.map(l => l.trim()).filter(Boolean)
}
