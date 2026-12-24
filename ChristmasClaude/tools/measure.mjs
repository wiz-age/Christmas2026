// 两项量化：node tools/measure.mjs fps|glow
// fps 必须用前台可见窗口，无头浏览器的 RAF 会被限速，数字不可信。
import { appendFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createServer, preview } from 'vite'
const mode = process.argv[2], fps = mode === 'fps'
const server = fps ? await preview({ logLevel: 'error', preview: { host: '127.0.0.1', port: 5188 } })
  : await createServer({ logLevel: 'error', server: { hmr: false, watch: null, host: '127.0.0.1', port: 5189 } })
if (!fps) await server.listen()
const browser = await chromium.launch({ channel: 'chrome', headless: !fps, args: ['--use-angle=metal', '--window-size=1460,1020'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const out = {}
try {
  await page.goto(server.resolvedUrls.local[0] + (fps ? '' : '?review'))
  await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 45000 })
  if (fps) {
    await page.bringToFront()
    await page.click('#enter')
    const count = () => page.evaluate(() => new Promise(done => {
      const t = []
      const f = now => { t.push(now); now - t[0] < 4000 ? requestAnimationFrame(f) : done(t) }
      requestAnimationFrame(f)
    })).then(t => { const d = t.slice(1).map((v, i) => v - t[i]).sort((a, b) => a - b); return { fps: +(1000 / (d.reduce((a, b) => a + b) / d.length)).toFixed(1), p95ms: +d[Math.floor(d.length * .95)].toFixed(1) } })
    out.walk = await count()
    await page.keyboard.press('2'); await page.keyboard.press('e'); await page.waitForTimeout(5000)
    out.tree = await count()
    await page.keyboard.press('4'); out.hearth = await count()
    out.canvas = await page.evaluate(() => [document.getElementById('scene').width, document.getElementById('scene').height])
    out.visible = await page.evaluate(() => document.visibilityState)
  } else for (const [name, view, on] of [['street', 0, 1], ['tree', 1, 1], ['treeDark', 1, 0]]) {
    out[name] = await page.evaluate(([v, on]) => {
      const gl = document.getElementById('scene').getContext('webgl2'), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight
      window.review.set(v, 14, on)
      const grab = a => { window.review.glow(a); const p = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, p); return p }
      const off = grab(false), yes = grab(true), l = (p, i) => p[i] * .2126 + p[i + 1] * .7152 + p[i + 2] * .0722
      let black = 0, white = 0, a = 0, b = 0, n = 0
      for (let i = 0; i < yes.length; i += 4) { const y = l(yes, i); black += y < 4; white += y > 251; if (i / 4 < w * h * .45) { a += l(off, i); b += y; n++ } }
      return { black: +(black / (w * h) * 100).toFixed(2), white: +(white / (w * h) * 100).toFixed(2), groundOff: +(a / n).toFixed(1), groundOn: +(b / n).toFixed(1) }
    }, [view, on])
  }
  console.log(mode, JSON.stringify(out))
  await appendFile('docs/worklog.jsonl', JSON.stringify({ event: mode, ...out, at: new Date().toLocaleString('sv-SE') }) + '\n')
} finally { await browser.close(); await server.close?.() }
