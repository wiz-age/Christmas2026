// 生产包烟雾测试：真实 requestAnimationFrame、真实点击和键盘，不走 review 后门。
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'
import { preview } from 'vite'
import { cardLink, readCard } from '../src/card.js'

const dir = resolve('captures', process.env.TAKE || 'smoke')
await mkdir(dir, { recursive: true })
const server = await preview({ logLevel: 'error', preview: { host: '127.0.0.1', port: 5186 } })
const base = server.resolvedUrls.local[0]
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'chrome', args: ['--use-angle=metal', '--enable-gpu'] })
const card = { to: '小雨', msg: '今年也辛苦啦，回家路上慢一点，热汤给你留着。', from: '老金' }
const WECHAT = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.60(0x18003c2f) NetType/WIFI Language/zh_CN'

async function open(name, options, url) {
  const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'], ...options }), page = await context.newPage(), errors = []
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('response', r => {
    if (!/^(data|blob):/.test(r.url()) && (!r.url().startsWith(base) || r.status() >= 400)) errors.push(`${r.status()} ${r.url()}`)
  })
  await page.goto(url)
  await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 45000 })
  assert.equal(await page.getAttribute('body', 'data-ready'), 'true', errors.join('\n'))
  assert.equal(await page.evaluate(() => 'review' in window), false, '生产包不能暴露 review')
  const ready = await page.evaluate(() => Math.round(performance.now()))
  await page.screenshot({ path: `${dir}/${name}-boot.jpg`, type: 'jpeg', quality: 88 })
  return { page, errors, ready, close: async () => { assert.deepEqual(errors, []); await context.close() } }
}

async function desktop() {
  const t = await open('desktop', { viewport: { width: 1440, height: 900 } }, base)
  const { page } = t
  assert.equal(await page.textContent('#enter'), '走进雪夜')
  await page.click('#enter')
  await page.waitForSelector('#sound[aria-pressed=true]')
  // 按键立刻接管自动行走
  await page.keyboard.down('w')
  await page.waitForSelector('#light:visible', { timeout: 25000 })
  await page.keyboard.up('w')
  await page.keyboard.press('e')
  await page.waitForSelector('#write:visible', { timeout: 15000 })
  await page.screenshot({ path: `${dir}/desktop-lit.jpg`, type: 'jpeg', quality: 90 })
  for (const key of ['3', '4', '1', '2']) await page.keyboard.press(key)
  await page.click('#write')
  await page.fill('#f-to', card.to)
  await page.fill('#f-msg', card.msg)
  await page.fill('#f-from', card.from)
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${dir}/desktop-compose.jpg`, type: 'jpeg', quality: 90 })
  await page.click('#copy')
  await page.waitForFunction(() => document.getElementById('copy').textContent.startsWith('已复制'))
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  assert.equal(copied, cardLink(base, card))
  await page.click('#poster')
  await page.waitForSelector('#result[open]')
  const src = await page.getAttribute('#result-image', 'src')
  await import('node:fs').then(fs => fs.writeFileSync(`${dir}/poster.jpg`, Buffer.from(src.split(',')[1], 'base64')))
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#download')])
  assert.equal(await download.failure(), null)
  await t.close()
  return { ready: t.ready, copied, posterKB: Math.round(src.length * .75 / 1024) }
}

async function phone() {
  const t = await open('phone', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: WECHAT }, cardLink(base, card))
  const { page } = t
  assert.equal(await page.textContent('#boot-title'), card.to)
  assert.ok((await page.title()).startsWith(card.to))
  await page.tap('#enter')
  await page.waitForSelector('#light:visible', { timeout: 40000 })
  await page.tap('#light')
  await page.waitForSelector('#write:visible', { timeout: 20000 })
  await page.screenshot({ path: `${dir}/phone-lit.jpg`, type: 'jpeg', quality: 90 })
  await page.tap('#views button:nth-child(4)')
  await page.waitForTimeout(900)
  await page.screenshot({ path: `${dir}/phone-card.jpg`, type: 'jpeg', quality: 90 })
  await page.tap('#photo')
  await page.waitForSelector('#result[open]')
  assert.equal(await page.isVisible('#download'), false, '微信里不显示没用的下载按钮')
  await page.tap('#result .close')
  await page.setViewportSize({ width: 844, height: 390 })
  await page.waitForTimeout(500)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  await page.screenshot({ path: `${dir}/phone-landscape.jpg`, type: 'jpeg', quality: 90 })
  await t.close()
  return { ready: t.ready }
}

async function hostile() {
  const bad = { to: '<img src=x onerror=window.hacked=1>', msg: '"><script>window.hacked=1</script>', from: '\u202Eabc' }
  const t = await open('hostile', { viewport: { width: 900, height: 600 } }, `${base}?${new URLSearchParams(bad)}`)
  await t.page.click('#enter')
  await t.page.waitForTimeout(400)
  assert.equal(await t.page.evaluate(() => window.hacked), undefined)
  assert.equal(await t.page.locator('#boot img, #boot script').count(), 0)
  assert.equal(readCard('?' + new URLSearchParams(bad)).from, 'abc')
  await t.close()
  return 'ok'
}
try {
  const [a, b, c] = await Promise.all([desktop(), phone(), hostile()])
  console.log(JSON.stringify({ desktop: a, phone: b, hostile: c }, null, 1))
} finally {
  await browser.close()
  await server.close()
}
