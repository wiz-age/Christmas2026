// 文章配图：封面、贺卡样张、入口二维码、光照图开关、动捕同帧对照。
// 换域名后重跑：SITE=https://你的域名/ node tools/stills.mjs
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
import qrcode from 'qrcode-generator'
import { createServer } from 'vite'
import { cardLink } from '../src/card.js'
const SITE = process.env.SITE || 'https://freeman5860.github.io/SnowTown/'
const vite = await createServer({ logLevel: 'error', server: { hmr: false, watch: null, host: '127.0.0.1', port: 5197 } })
await vite.listen()
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal'] })
async function shoot(width, height, scale, card, jobs) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale, reducedMotion: 'reduce' })
  await page.goto(`${vite.resolvedUrls.local[0]}?review&${new URLSearchParams(card)}`)
  await page.waitForFunction(() => document.body.dataset.ready === 'true')
  await page.evaluate(() => { document.getElementById('hud').style.display = 'none' })
  for (const [path, view, time, on, glow] of jobs) {
    await page.evaluate(([v, t, on, g]) => { window.review.set(v, t, on); window.review.glow(g) }, [view, time, on, glow ?? true])
    await page.screenshot({ path, type: 'jpeg', quality: 92 })
  }
  if (path0(jobs) === 'docs/images/cover.jpg') {
    const data = { to: '小雨', msg: '今年也辛苦啦，回家路上慢一点，热汤给你留着。', from: '老金' }
    const url = await page.evaluate(([d, u]) => window.review.poster(d, u), [data, cardLink(SITE, data)])
    writeFileSync('docs/images/04_poster.jpg', Buffer.from(url.split(',')[1], 'base64'))
  }
  await page.close()
}
const path0 = jobs => jobs[0][0]
const near = { x: 3.62, z: 8.35, yaw: .1, pitch: -.21 }, L = 5
await Promise.all([
  shoot(1410, 600, 1.4, { to: '正在看文章的你', msg: '送你一张能走进去的圣诞贺卡' }, [['docs/images/cover.jpg', { x: .75, z: 10.6, yaw: -.02, pitch: .1 }, 12.05, 1]]),
  shoot(1200, 750, 1, {}, [['captures/glow-off.jpg', 0, 14, 1, false], ['captures/glow-on.jpg', 0, 14, 1, true]]),
  shoot(480, 640, 1.5, {}, [['captures/bot-0.jpg', near, L * 3, 1], ['captures/bot-22.jpg', near, L * 3 + 22 / 24, 1], ['captures/bot-48.jpg', near, L * 3 + 48 / 24, 1]]),
])
await browser.close()
await vite.close()
const qr = qrcode(0, 'M')
qr.addData(SITE)
qr.make()
writeFileSync('captures/entry.gif', Buffer.from(qr.createDataURL(14, 56).split(',')[1], 'base64'))
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', 'captures/entry.gif', '-frames:v', '1', '-update', '1', 'docs/images/09_entry_qr.png'])
console.log('二维码指向', SITE)
