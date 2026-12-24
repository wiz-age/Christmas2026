import { spawn } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const port = 4177
const origin = `http://127.0.0.1:${port}/snow/`
const out = join(root, 'captures', 'smoke')

function wait(ms) { return new Promise(r => setTimeout(r, ms)) }

async function preview() {
  const child = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--base', '/snow/'], {
    cwd: root, stdio: ['ignore', 'pipe', 'pipe']
  })
  let log = ''
  child.stdout.on('data', d => { log += d })
  child.stderr.on('data', d => { log += d })
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(origin)
      if (res.ok) return child
    } catch {}
    if (child.exitCode !== null) throw Error(log || 'preview 未能启动')
    await wait(250)
  }
  child.kill()
  throw Error(log || 'preview 超时')
}

async function visit(browser, viewport, mobile, name) {
  const context = await browser.newContext({
    viewport, deviceScaleFactor: mobile ? 3 : 1, isMobile: mobile, hasTouch: mobile,
    acceptDownloads: true
  })
  const page = await context.newPage()
  const errors = []
  const external = []
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('response', r => {
    if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`)
    if (!r.url().startsWith(origin) && !r.url().startsWith('blob:') && !r.url().startsWith('data:')) external.push(r.url())
  })
  await page.goto(origin + '?to=' + encodeURIComponent('小雪') + '&msg=' + encodeURIComponent('圣诞快乐'), { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 60000 })
  if (await page.evaluate(() => 'review' in window || 'baked' in window)) throw Error('生产包暴露了开发钩子')
  await page.waitForTimeout(700)
  const letter = page.locator('#letter')
  if (await letter.isVisible()) await page.locator('#letter .close, dialog .close').first().click()
  await page.locator('#audio').click()
  await page.waitForTimeout(250)
  if (await page.locator('#audio').getAttribute('aria-pressed') !== 'true') throw Error(name + ' 声音未开启')
  await page.locator('#next-place').click()
  await page.waitForTimeout(200)
  const place = await page.locator('#place span').innerText()
  if (place === '星光树下') throw Error(name + ' 地点没有切换')
  await page.keyboard.press('h')
  if (!(await page.locator('#restore').isVisible())) throw Error(name + ' 隐藏界面失败')
  await page.locator('#restore').click()
  if (mobile) {
    await page.setViewportSize({ width: 844, height: 390 })
    await page.waitForTimeout(200)
  }
  if (!mobile) {
    const download = page.waitForEvent('download')
    await page.locator('#shoot').click()
    const file = await download
    if (await file.failure()) throw Error('照片下载失败')
  }
  await page.screenshot({ path: join(out, name + '.png') })
  if (errors.length) throw Error(name + '\n' + errors.join('\n'))
  if (external.length) throw Error(name + ' 外部请求 ' + external.join(', '))
  await context.close()
  console.log(name, 'ok', place)
}

await mkdir(out, { recursive: true })
const server = await preview()
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'chrome' })
try {
  await visit(browser, { width: 1440, height: 900 }, false, 'desktop')
  await visit(browser, { width: 390, height: 844 }, true, 'mobile')
  await writeFile(join(out, 'ok.txt'), 'desktop and mobile smoke passed\n')
} finally {
  await browser.close()
  server.kill()
}
