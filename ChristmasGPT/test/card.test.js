import test from 'node:test'
import assert from 'node:assert/strict'
import { cardURL, defaultCard, glyphs, parseCard } from '../src/card.js'
import { ground, viewpoint } from '../src/plan.js'
import { passable, walk } from '../src/walk.js'

test('没有参数时不打开收件信', () => {
  assert.equal(parseCard(''), null)
  assert.equal(parseCard('?review'), null)
})

test('祝福写回链接后能原样读出', () => {
  const url = cardURL('https://example.com/snow/?to=旧#x', { to: '小鹿', msg: '圣诞快乐，明年见第一场雪。' })
  const card = parseCard(new URL(url).search)
  assert.equal(card.to, '小鹿')
  assert.equal(card.msg, '圣诞快乐，明年见第一场雪。')
  assert.equal(new URL(url).hash, '')
})

test('链接里的控制字符和超长文本会被收住', () => {
  const card = parseCard('?to=' + encodeURIComponent('  小\u202E鹿&朋友  ') + '&msg=' + encodeURIComponent('一'.repeat(80)))
  assert.equal(card.to.includes('\u202E'), false)
  assert.equal(glyphs(card.msg).length, 36)
  assert.equal(parseCard('?to=%20%20'), null)
})

test('四个预设都站在可走的雪地上', () => {
  for (const aspect of [1.6, 0.46]) {
    for (let i = 0; i < 4; i++) {
      const p = viewpoint(i, aspect)
      assert.equal(passable(p.x, p.z), true, `${p.name} ${aspect}`)
      assert.ok(Number.isFinite(ground(p.x, p.z)))
    }
  }
})

test('树干和木屋挡得住，广场入口走得通', () => {
  assert.equal(passable(0, 0), false)
  assert.equal(passable(-8.25, -1.6), false)
  const p = { x: 0, z: 12.2 }
  walk(p, 0, -6)
  assert.ok(p.z > 5.1 && p.z < 7.2)
  assert.equal(passable(p.x, p.z), true)
})
