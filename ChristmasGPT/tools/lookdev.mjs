import { spawn } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { PNG } from 'pngjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const mode = process.argv[2] || 'look'
const take = process.env.TAKE || new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
const out = join(root, 'captures', take)
const port = 5177
const origin = `http://127.0.0.1:${port}`

const shots = {
  look: [
    ['plaza', { x: 0, z: 12.2, yaw: 0, pitch: 0.145 }],
    ['sign', { x: 0, z: 5.2, yaw: 0, pitch: -0.145 }],
    ['hearth', { x: 3.47, z: -3.94, yaw: 0.81, pitch: -0.07 }],
    ['back', { x: -2.58, z: -7.18, yaw: 2.94, pitch: 0.37 }]
  ],
  district: [
    ['east-edge', { x: 10.4, z: 4.2, yaw: -1.2, pitch: 0.08 }],
    ['west-edge', { x: -10.2, z: 3.4, yaw: 1.15, pitch: 0.06 }],
    ['south-back', { x: 0.4, z: 14.4, yaw: 3.05, pitch: 0.12 }],
    ['north-gap', { x: 0.2, z: -8.2, yaw: 0.2, pitch: 0.04 }],
    ['snowman', { x: 1.7, z: 6.4, yaw: -0.7, pitch: -0.18 }],
    ['mailbox', { x: -1.6, z: 6.5, yaw: 0.85, pitch: -0.2 }]
  ]
}

function wait(ms) { return new Promise(r => setTimeout(r, ms)) }

async function serve() {
  const child = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    cwd: root, stdio: ['ignore', 'pipe', 'pipe']
  })
  let log = ''
  child.stdout.on('data', d => { log += d })
  child.stderr.on('data', d => { log += d })
  for (let i = 0; i < 80; i++) {
    try {
      const res = await fetch(origin)
      if (res.ok) return child
    } catch {}
    if (child.exitCode !== null) throw Error(log || 'vite 未能启动')
    await wait(250)
  }
  child.kill()
  throw Error(log || 'vite 启动超时')
}

async function open(browser, query) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`) })
  await page.goto(origin + '/' + query, { waitUntil: 'domcontentloaded' })
  return { page, errors }
}

function savePng(file, b64) {
  return writeFile(file, Buffer.from(b64, 'base64'))
}

async function bake(browser) {
  const { page, errors } = await open(browser, '?bake')
  const data = await page.waitForFunction(() => window.baked, null, { timeout: 180000 }).then(h => h.jsonValue())
  if (errors.length) throw Error(errors.join('\n'))
  const bytes = Buffer.from(Uint16Array.from(data).buffer)
  await writeFile(join(root, 'public', 'bounces.bin'), bytes)
  console.log('wrote public/bounces.bin', bytes.length)
  await page.close()
}

async function capture(browser, list) {
  await mkdir(out, { recursive: true })
  const { page, errors } = await open(browser, '?review')
  await page.waitForFunction(() => document.body.dataset.ready === 'true' && window.review, null, { timeout: 60000 })
  await page.evaluate(() => window.review.play(false))
  for (const [name, pose] of list) {
    await page.evaluate(p => {
      window.review.set(p, 3.6, 0)
      for (let i = 0; i < 8; i++) window.review.step(0)
    }, pose)
    await savePng(join(out, name + '.png'), await page.evaluate(() => window.review.capture()))
    const stats = await page.evaluate(() => window.review.stats())
    console.log(name, stats.calls, 'draws', stats.triangles, 'tris')
  }
  const metrics = await page.evaluate(() => {
    window.review.set(0, 3.6, 0)
    for (let i = 0; i < 6; i++) window.review.step(0)
    return window.review.metrics()
  })
  await writeFile(join(out, 'metrics.json'), JSON.stringify(metrics, null, 2))
  console.log('metrics', metrics)
  if (errors.length) throw Error(errors.join('\n'))
  await page.close()
  return metrics
}

async function walk(browser) {
  const { page, errors } = await open(browser, '?review')
  await page.waitForFunction(() => window.review, null, { timeout: 60000 })
  await page.evaluate(() => { window.review.play(false); window.review.set(0, 3.6, 0) })
  const before = await page.evaluate(() => window.review.stats())
  await page.keyboard.down('KeyW')
  await page.evaluate(() => { for (let i = 0; i < 90; i++) window.review.step(1 / 30) })
  await page.keyboard.up('KeyW')
  const after = await page.evaluate(() => window.review.stats())
  if (!(after.z < before.z - 1.2)) throw Error(`向前走没有推进 ${before.z} -> ${after.z}`)
  if (!(after.steps > before.steps)) throw Error('行走没有留下脚印')
  await page.mouse.move(720, 450)
  await page.mouse.down()
  await page.mouse.move(980, 450, { steps: 8 })
  await page.mouse.up()
  await page.evaluate(() => window.review.step(0))
  const turned = await page.evaluate(() => window.review.stats())
  if (Math.abs(turned.yaw - after.yaw) < 0.2) throw Error('拖动没有改变朝向')
  await page.keyboard.down('KeyW')
  await page.evaluate(() => { for (let i = 0; i < 160; i++) window.review.step(1 / 30) })
  await page.keyboard.up('KeyW')
  const blocked = await page.evaluate(() => window.review.stats())
  if (Math.hypot(blocked.x, blocked.z) < 2.45) throw Error(`走进了圣诞树 ${blocked.x}, ${blocked.z}`)
  console.log('walk', { before, after, turned, blocked })
  if (errors.length) throw Error(errors.join('\n'))
  await page.close()
}

async function film(browser) {
  await mkdir(out, { recursive: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', e => errors.push(String(e)))
  await page.goto(origin + '/?review&to=' + encodeURIComponent('小鹿') + '&msg=' + encodeURIComponent('愿今夜，有人为你留一盏灯。'))
  await page.waitForFunction(() => window.review, null, { timeout: 60000 })
  await page.evaluate(() => window.review.play(false))
  const fps = 24, seconds = 5
  const path = []
  for (let i = 0; i < fps * seconds; i++) {
    const u = i / (fps * seconds - 1)
    const pose = {
      x: Math.sin(u * 0.7) * 0.15,
      z: 12.05 - u * 6.55,
      yaw: Math.sin(u * Math.PI) * 0.04,
      pitch: 0.14 - u * 0.26
    }
    path.push(pose)
    await page.evaluate(([p, t]) => {
      window.review.set(p, t, t > 3.4 ? Math.max(0, 1 - (t - 3.4) / 0.8) : 0)
      window.review.step(0)
    }, [pose, 2.2 + i / fps])
    await savePng(join(out, `f${String(i).padStart(3, '0')}.jpg`), await page.evaluate(() => window.review.capture('image/jpeg')))
  }
  const pcm = Buffer.from(await page.evaluate(p => window.review.track(p), path), 'base64')
  const wav = Buffer.alloc(44 + pcm.length)
  wav.write('RIFF', 0)
  wav.writeUInt32LE(36 + pcm.length, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(2, 22)
  wav.writeUInt32LE(48000, 24)
  wav.writeUInt32LE(48000 * 4, 28)
  wav.writeUInt16LE(4, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(pcm.length, 40)
  pcm.copy(wav, 44)
  await writeFile(join(out, 'sound.wav'), wav)
  if (errors.length) throw Error(errors.join('\n'))
  console.log('frames', fps * seconds, 'in', out)
  await page.close()
}

const server = await serve()
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'chrome' })
try {
  if (mode === 'bake') await bake(browser)
  else if (mode === 'walk') await walk(browser)
  else if (mode === 'film') await film(browser)
  else if (mode === 'district') await capture(browser, shots.district)
  else {
    const metrics = await capture(browser, shots.look)
    if (metrics.black > 0.05 || metrics.white > 0.05) throw Error('明暗裁切超出 5%')
    if (metrics.shadowLift < 0.1) console.warn('暗部间接光抬升偏弱', metrics.shadowLift)
  }
} finally {
  await browser.close()
  server.kill()
}
