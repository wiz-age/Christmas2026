// Lookdev：固定时钟、固定机位，让每一轮截图能逐张对比。
// node tools/lookdev.mjs [机位…]   TAKE=轮次名  NOTE=这轮改了什么  MOBILE=1
import { appendFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const VIEWS = {
  street: [0, 14, 1],
  dark: [0, 14, 0],
  tree: [1, 14, 1],
  treedark: [1, 14, 0],
  doudou: [2, 12.1, 1],
  doudoulow: [{ x: 3.7, z: 8.6, yaw: .13, pitch: -.18 }, 10.05, 1],
  hearth: [3, 14, 1],
  sign: [{ x: 0, z: 9, yaw: 0, pitch: .03 }, 14, 1],
  cabin: [{ x: -4.4, z: 5.4, yaw: 1.06, pitch: .06 }, 14, 1],
  church: [{ x: -1.4, z: -10.5, yaw: -.03, pitch: .2 }, 14, 1],
  back: [{ x: 1.6, z: -8.5, yaw: Math.PI + .1, pitch: .16 }, 14, 1],
  snow: [{ x: -1.6, z: 15.8, yaw: .5, pitch: -.72 }, 14, 1],
  roof: [{ x: -4.2, z: 20.6, yaw: 1.15, pitch: .12 }, 14, 1],
  room: [{ x: -14.6, z: .4, yaw: -1.9, pitch: -.05 }, 14, 1],
  ornament: [{ x: 1.6, z: 4.1, yaw: .5, pitch: .3 }, 14, 1],
  aurora: [{ x: 0, z: 22, yaw: .35, pitch: .62 }, 14, 0],
}
const take = process.env.TAKE || 'view', mobile = Boolean(process.env.MOBILE)
const names = process.argv.slice(2).filter(n => VIEWS[n]), list = names.length ? names : Object.keys(VIEWS)
const dir = resolve('captures', take)
await mkdir(dir, { recursive: true })
const started = Date.now()
const vite = await createServer({ logLevel: 'error', server: { hmr: false, watch: null, host: '127.0.0.1', port: Number(process.env.PORT || 5184) } })
await vite.listen()
const url = `${vite.resolvedUrls.local[0]}?review&${process.env.QUERY || ''}`
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] })
const errors = []
async function worker(share) {
  const page = await browser.newPage(mobile
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, reducedMotion: 'reduce' }
    : { viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  page.on('pageerror', e => errors.push(String(e.stack || e)))
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text())
    else if (m.text().startsWith('timing') && share.first) console.log(m.text())
  })
  await page.goto(url)
  await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 60000 })
  if (await page.getAttribute('body', 'data-ready') === 'error') return
  await page.evaluate(() => { document.getElementById('hud').style.display = 'none' })
  for (let name; (name = share.queue.shift());) {
    const s = await page.evaluate(([v]) => { window.review.set(...v); window.review.step(0); return window.review.stats() }, [VIEWS[name]])
    await page.screenshot({ path: `${dir}/${name}.jpg`, type: 'jpeg', quality: 90 })
    console.log(name.padEnd(10), `${s.calls} draws  ${(s.triangles / 1000).toFixed(0)}k tris`)
  }
}
try {
  const share = { queue: [...list], first: true }
  await worker(share)
} finally {
  await browser.close()
  await vite.close()
}
const unique = [...new Set(errors)]
for (const e of unique) console.error('ERROR', e.slice(0, 1500))
await appendFile('docs/worklog.jsonl', JSON.stringify({ event: 'lookdev', take, note: process.env.NOTE || '', mobile, shots: list.length, errors: unique.length, seconds: Math.round((Date.now() - started) / 1000), at: new Date().toLocaleString('sv-SE') }) + '\n')
console.log(`${dir}  ${((Date.now() - started) / 1000).toFixed(1)}s`)
process.exitCode = unique.length ? 1 : 0
