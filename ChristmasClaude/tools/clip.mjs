// 固定时钟逐帧出片：node tools/clip.mjs wide|tall
import { spawn } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { once } from 'node:events'
import { chromium } from 'playwright'
import { createServer } from 'vite'
const tall = process.argv[2] === 'tall', [width, height] = tall ? [720, 1280] : [1280, 720], FPS = 24
await mkdir('docs/media', { recursive: true })
const vite = await createServer({ logLevel: 'error', server: { hmr: false, watch: null, host: '127.0.0.1', port: tall ? 5191 : 5190 } })
await vite.listen()
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal'] })
const page = await browser.newPage({ viewport: { width, height } })
await page.goto(`${vite.resolvedUrls.local[0]}?review&to=${encodeURIComponent('小雨')}&msg=${encodeURIComponent('今年也辛苦啦，回家路上慢一点，热汤给你留着。')}&from=${encodeURIComponent('老金')}`)
await page.waitForFunction(() => document.body.dataset.ready === 'true')
const scenes = [
  ['walk', 5, () => window.review.set(0, 20, 0)],
  ['light', 6, () => window.review.set({ x: 0, z: 13.2, yaw: 0, pitch: .19 }, 30, 0)],
  ['doudou', 5, () => window.review.set({ x: 3.6, z: 8.9, yaw: .05, pitch: -.1 }, 40, 1)],
  ['hearth', 3.5, () => window.review.set(3, 50, 1)],
]
const start = Date.now()
for (const [name, seconds, set] of scenes) {
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-crf', '18', '-preset', 'fast', '-pix_fmt', 'yuv420p', `captures/clip-${tall ? 'tall' : 'wide'}-${name}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] })
  await page.evaluate(set)
  if (name === 'walk') { await page.evaluate(() => document.getElementById('scene').focus()); await page.keyboard.down('w') }
  const total = seconds * FPS
  for (let i = 0; i < total; i += 12) {
    const batch = await page.evaluate(([i, n, name]) => {
      const c = document.getElementById('scene'), out = []
      for (let k = 0; k < n; k++) {
        if (name === 'light' && i + k === 14) window.review.light()
        window.review.step(1 / 24)
        out.push(c.toDataURL('image/jpeg', .93).split(',')[1])
      }
      return out
    }, [i, Math.min(12, total - i), name])
    for (const b of batch) if (!ff.stdin.write(Buffer.from(b, 'base64'))) await once(ff.stdin, 'drain')
  }
  if (name === 'walk') await page.keyboard.up('w')
  ff.stdin.end()
  await once(ff, 'close')
}
await browser.close()
await vite.close()
console.log(process.argv[2], `${((Date.now() - start) / 1000).toFixed(1)}s`)
