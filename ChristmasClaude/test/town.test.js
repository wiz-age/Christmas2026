import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { DEFAULT, LIMITS, cardLink, clean, readCard, wrap } from '../src/card.js'
import { CHURCH, DOUDOU, EYE, SIGN, cabin, canStand, firs, floor, ground, houses, indoors, openings, openingWorld, toLocal, toWorld, viewpoints } from '../src/layout.js'

test('贺卡链接往返一致，中文、emoji、空格、& 都不丢', () => {
  const card = { to: '小雨 & 小林', msg: '平安夜快乐🎄 100% 开心 a+b=c', from: '老金' }
  const url = cardLink('https://example.com/SnowTown/?x=1#y', card)
  assert.ok(url.startsWith('https://example.com/SnowTown/?to='))
  assert.ok(!url.includes('+') && !url.includes('#'))
  const back = readCard(new URL(url).search)
  assert.deepEqual({ to: back.to, msg: back.msg, from: back.from }, card)
  assert.equal(back.personal, true)
})
test('没有参数时用默认祝福，且不算私人贺卡', () => {
  assert.deepEqual(readCard(''), { to: '', msg: DEFAULT.msg, from: '', personal: false })
})
test('超长、控制字符、双向覆盖符会被处理，emoji 不会被切成半个', () => {
  assert.equal(clean('a\u202Eb\u200Bc\u0007', 10), 'abc')
  assert.equal([...clean('好'.repeat(200), LIMITS.msg)].length, LIMITS.msg)
  assert.equal(clean('👨‍👩‍👧'.repeat(5), 2), '👨‍👩‍👧'.repeat(2))
  assert.equal(clean('<img src=x onerror=alert(1)>', 60), '<img src=x onerror=alert(1)>')
})
test('断行不超宽，标点不落行首，文字不丢', () => {
  const measure = s => [...s].length
  const text = '愿你今夜有雪可踩，有火可烤，有人可想。Merry Christmas'
  const lines = wrap(text, 9, measure)
  assert.equal(lines.join('').replace(/\s/g, ''), text.replace(/\s/g, ''))
  for (const line of lines) {
    assert.ok(!/^[，。]/.test(line), line)
    assert.ok(measure(line) <= 10, line)
  }
})
test('局部坐标与世界坐标互逆', () => {
  for (const b of [...houses, CHURCH]) {
    const [x, z] = toWorld(b, 1.3, -.7), [lx, lz] = toLocal(b, x, z)
    assert.ok(Math.abs(lx - 1.3) < 1e-9 && Math.abs(lz + .7) < 1e-9)
  }
})
test('四个机位都站得住，壁炉机位在屋里', () => {
  for (const v of viewpoints) assert.ok(canStand(v.x, v.z), v.name)
  assert.ok(indoors(viewpoints[3].x, viewpoints[3].z))
})

// 用网格洪泛验证：从起点一步步走，真的能走到每个该去的地方。
function reach(start) {
  const step = .2, key = (i, j) => i * 1000 + j, seen = new Set(), queue = [[Math.round(start.x / step), Math.round(start.z / step)]]
  seen.add(key(...queue[0]))
  for (let q = 0; q < queue.length; q++) {
    const [i, j] = queue[q]
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = [i + a, j + b], k = key(...n)
      if (!seen.has(k) && canStand(n[0] * step, n[1] * step)) { seen.add(k); queue.push(n) }
    }
  }
  return (x, z) => seen.has(key(Math.round(x / step), Math.round(z / step)))
}
test('从雪街能步行到圣诞树、豆豆、教堂门口和壁炉前', () => {
  const can = reach(viewpoints[0])
  for (const v of viewpoints) assert.ok(can(v.x, v.z), v.name)
  assert.ok(can(CHURCH.x, CHURCH.z + CHURCH.d / 2 + 2), '教堂门口')
  assert.ok(!can(houses[1].x, houses[1].z), '别人家不能穿墙进')
  assert.ok(!can(0, 0), '树心不能站')
  assert.ok(!can(DOUDOU.x, DOUDOU.z), '不能踩在豆豆身上')
  assert.ok(!can(SIGN.x, SIGN.z), '不能穿过灯牌')
})
test('脚下连续：任意 10 厘米落差不超过 12 厘米，进门有一级台阶', () => {
  for (let x = -40; x < 40; x += .5) for (let z = -40; z < 40; z += .5) {
    if (!canStand(x, z) || !canStand(x + .1, z)) continue
    assert.ok(Math.abs(floor(x + .1, z) - floor(x, z)) < .12, `${x},${z}`)
  }
  assert.ok(floor(cabin.x, cabin.z) > ground(cabin.x, cabin.z))
})
test('冷杉不长在路上，也不穿进房子', () => {
  assert.ok(firs.length > 120)
  for (const t of firs) for (const b of houses) assert.ok(Math.hypot(t.x - b.x, t.z - b.z) >= 7)
})
test('烘光窗户都贴着外墙、朝外', () => {
  for (const b of [...houses, CHURCH]) for (const o of openings(b)) {
    const w = openingWorld(b, o)
    assert.ok(Math.abs(Math.hypot(w.nx, w.nz) - 1) < 1e-9)
    assert.ok((w.x - b.x) * w.nx + (w.z - b.z) * w.nz > 2)
  }
})
test('动捕曲线 120 帧完整，首尾能循环', () => {
  const m = JSON.parse(readFileSync(new URL('../public/doudou/motion.json', import.meta.url)))
  assert.equal(m.frames, 120)
  assert.equal(m.fps, 24)
  for (const [k, c] of Object.entries(m.curves)) {
    assert.equal(c.length, 120, k)
    assert.ok(c.every(Number.isFinite), k)
  }
  assert.ok(Math.abs(m.curves.ballUp[0] - m.curves.ballUp[119]) < .02)
  assert.ok(Math.max(...m.curves.ballUp) - Math.min(...m.curves.ballUp) > .5, '举得足够高')
  assert.ok(EYE > 1.5)
})
