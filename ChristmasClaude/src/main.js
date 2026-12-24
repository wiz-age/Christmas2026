import * as T from 'three'
import './style.css'
import { DOUDOU, TREE, floor, ground, houses, lamps, openings, openingWorld, viewpoints } from './layout.js'
import { readCard } from './card.js'
import { bakeGlow, glow, treeColor } from './glow.js'
import { noiseMap } from './textures.js'
import { moonDir, mountains, sky } from './sky.js'
import { footprints, snowGround } from './snow.js'
import { snowfall } from './snowmat.js'
import { palette, signFrame, village } from './village.js'
import { christmasTree, forest } from './trees.js'
import { gifts, hearth } from './cabin.js'
import { lightSign, paperCard } from './sign.js'
import { doudou } from './doudou.js'
import { chimneySmoke, contact, lampGlass } from './fx.js'
import { Batch } from './build.js'
import { film } from './film.js'
import { walker } from './walk.js'
import { soundscape } from './sound.js'
import { hud } from './hud.js'

const $ = id => document.getElementById(id)
const params = new URLSearchParams(location.search)
const review = import.meta.env.DEV && params.has('review')
const mobile = matchMedia('(pointer:coarse)').matches
const canvas = $('scene'), breathe = () => new Promise(r => setTimeout(r, 0))
const { damp, smoothstep, lerp } = T.MathUtils

async function main() {
  const card = readCard(location.search)
  const timing = { start: performance.now() }
  const renderer = new T.WebGLRenderer({ canvas, powerPreference: 'high-performance', alpha: false, antialias: false })
  if (!renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float')) throw new Error('no float colour buffer')
  renderer.info.autoReset = false
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(54, innerWidth / innerHeight, .06, 700)
  scene.fog = new T.FogExp2(0x0a1a36, .0036)
  const robot = doudou()
  robot.catch(() => {})
  await breathe()

  const noise = noiseMap(), m = palette()
  const baked = bakeGlow(renderer, mobile)
  const heaven = sky(renderer, noise, mobile)
  scene.add(heaven.mesh, mountains())
  const prints = footprints(renderer, mobile)
  scene.add(snowGround(noise, prints, mobile))
  await breathe()
  const town = village(m), wood = forest(mobile)
  await breathe()
  const tree = christmasTree(wood.map, mobile), paper = paperCard(), sign = lightSign()
  const room = hearth(m, noise, paper)
  const pile = new Batch(), gy = ground(0, 0) - .02
  gifts(pile, m.trim, [[-2.3, gy, 2.9, .62, .3], [-1.55, gy, 3.35, .44, -.4], [1.75, gy, 3.1, .56, .7], [-2.95, gy, 2.35, .4, 1], [2.5, gy, 2.7, .38, .2]])
  const flakes = snowfall(mobile), smoke = chimneySmoke(town.smoke, noise)
  scene.add(town.group, wood.group, tree.root, signFrame(m), sign.mesh, room.root, pile.build(), lampGlass(), flakes.mesh, smoke.mesh)
  const bot = await robot
  scene.add(bot.root, contact(DOUDOU.x, DOUDOU.z, .85))
  sign.draw(card)
  paper.draw(card)

  const moon = new T.DirectionalLight(0x86b0ff, .8)
  moon.position.copy(moonDir).multiplyScalar(90)
  moon.castShadow = true
  moon.shadow.mapSize.setScalar(mobile ? 2048 : 4096)
  Object.assign(moon.shadow.camera, { left: -42, right: 42, top: 40, bottom: -40, near: 1, far: 190 })
  moon.shadow.bias = -.0006
  moon.shadow.normalBias = .05
  scene.add(moon, moon.target)
  const hemi = new T.HemisphereLight(0x234a96, 0x101a34, .86)
  scene.add(hemi)
  renderer.shadowMap.needsUpdate = true

  // 在广场上抓一张 HDR 环境，玻璃球和豆豆的面罩反射的就是这座镇子本身。
  heaven.update(12, true)
  prints.update(0, 9)
  tree.update(0, 1)
  glow.glowTree.value.w = 1
  heaven.stars.value = 0
  flakes.mesh.visible = smoke.mesh.visible = false
  const pmrem = new T.PMREMGenerator(renderer)
  const env = pmrem.fromScene(scene, 0, .1, 600, { size: 256, position: new T.Vector3(1.6, 2, 9.4) }).texture
  // 只给金属、玻璃和清漆用。整张环境图是暖的，拿来当环境光会把月下的雪染黄。
  scene.traverse(o => {
    const s = o.material
    if (s?.isMeshStandardMaterial && (s.metalness > .5 || s.clearcoat > 0 || s.roughness < .2)) s.envMap = env
  })
  pmrem.dispose()
  heaven.stars.value = 1
  flakes.mesh.visible = smoke.mesh.visible = true
  timing.world = performance.now()

  const cabinDoor = openingWorld(houses[0], openings(houses[0]).find(o => o.door))
  const warm = new T.Color(1, .58, .25)
  const treeGlow = { at: new T.Vector3(TREE.x, 4.2, TREE.z), color: treeColor, power: 0 }
  const lens = film(renderer, scene, camera, mobile, [
    ...lamps.map(l => ({ at: new T.Vector3(l.x, ground(l.x, l.z) + 3.09, l.z), color: warm, power: .0135 })),
    treeGlow,
    { at: new T.Vector3(cabinDoor.x + .2, cabinDoor.y + .3, cabinDoor.z), color: warm, power: .012 },
  ])
  const sound = soundscape(room.at)
  const walk = walker(canvas, camera, $('stick'), (x, z, yaw, side, inside) => {
    if (!inside) prints.add(x, z, yaw, side)
    sound.step(inside, .7 + Math.min(.6, walk.player.speed * .16))
  })

  let time = 0, level = 0, goal = 0, tuned = 1, inside = 0, last = 0, lastPeak = 0
  let scale = 1, sampleTime = 0, samples = 0
  const budget = mobile ? 1_150_000 : 2_900_000
  function resize() {
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(budget / (innerWidth * innerHeight)))
    renderer.setSize(Math.round(innerWidth * ratio), Math.round(innerHeight * ratio), false)
    lens.resize(Math.round(canvas.width * scale), Math.round(canvas.height * scale))
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
  }
  addEventListener('resize', resize)
  // 长窗口、宽死区的自适应分辨率，机子跟不上时先降像素、不掉帧。
  function adapt(dt) {
    if (!dt || review || time < 1.5) return
    sampleTime += dt
    if (++samples && sampleTime < 2) return
    const fps = samples / sampleTime
    sampleTime = samples = 0
    const next = fps < 27 ? Math.max(.55, scale - .15) : fps > 52 ? Math.min(1, scale + .1) : scale
    if (Math.abs(next - scale) > .01) { scale = next; resize() }
  }
  function light(instant) {
    if (goal === 1) return false
    goal = 1
    if (instant) level = 1
    else sound.toll(time)
    return true
  }
  function draw() {
    renderer.info.reset()
    heaven.update(time, review)
    prints.update(walk.player.x, walk.player.z)
    const eased = smoothstep(level, 0, 1)
    tree.update(time, eased)
    glow.glowTree.value.w = eased * (.96 + .04 * Math.sin(time * 1.7))
    sign.update(.12 + .88 * smoothstep(level, .55, 1))
    treeGlow.power = .035 * eased
    room.update(time)
    flakes.uniforms.time.value = smoke.uniforms.time.value = time
    lens.render(time, { exposure: lerp(1.4, 1.32, eased) * lerp(1, .92, inside), haze: lerp(1, .12, inside) })
  }
  function tick(dt) {
    time += dt
    walk.update(dt)
    if (goal > level) level = Math.min(goal, level + dt / 4.6)
    inside = damp(inside, walk.player.inside ? 1 : 0, dt ? 4 : 1e4, dt || 1)
    bot.update(dt || .5, time, walk.player, canvas.height)
    const cycle = Math.floor((time - 47 / 24) / bot.length)
    if (cycle !== lastPeak) { lastPeak = cycle; sound.jingle() }
    sound.update(dt, time, walk.player, level)
    draw()
  }

  // 竖版贺卡图：临时换一个机位和画幅离屏拍一张，再还原。
  function snapshot(width, height, pose) {
    const keep = { p: camera.position.clone(), r: camera.rotation.clone(), fov: camera.fov, aspect: camera.aspect, level, inside }
    renderer.setSize(width, height, false)
    lens.resize(width, height)
    if (pose) {
      camera.position.set(pose.x, floor(pose.x, pose.z) + (pose.y ?? 1.6), pose.z)
      camera.rotation.set(pose.pitch, pose.yaw, 0, 'YXZ')
      camera.fov = pose.fov
      level = 1
      inside = 0
    }
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    bot.update(1, pose ? 2.05 : time, { x: camera.position.x, z: camera.position.z }, height)
    draw()
    const copy = Object.assign(document.createElement('canvas'), { width, height })
    copy.getContext('2d').drawImage(canvas, 0, 0)
    camera.position.copy(keep.p)
    camera.rotation.copy(keep.r)
    camera.fov = keep.fov
    level = keep.level
    inside = keep.inside
    resize()
    draw()
    return copy
  }

  const ui = hud({
    card, mobile, walk, sound, light, snapshot, review,
    repaint(next) { sign.draw(next); paper.draw(next) },
    state: () => ({ level, goal, time }),
  })
  let paused = review
  function frame(now) {
    if (!paused && !document.hidden) {
      const dt = last ? Math.min((now - last) / 1000, .08) : 0
      adapt(dt)
      tick(dt)
      ui.update()
    }
    last = now
    requestAnimationFrame(frame)
  }
  resize()
  if (review) {
    window.review = {
      set(preset, t = 12, on = 1) {
        walk.setView(preset)
        time = t
        level = goal = on
        tick(0)
      },
      step(dt) { tick(dt) },
      light: () => light(),
      poster: (data, url) => ui.poster(data, url).toDataURL('image/jpeg', .92),
      play(active) { paused = !active; last = 0 },
      snapshot: (...a) => snapshot(...a).toDataURL('image/jpeg', .92),
      glow(active) { glow.glowArea.value.z = active ? 1 / 64 : 1e3; draw() },
      card(next) { sign.draw(next); paper.draw(next) },
      stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, baked, samples: lens.samples, prints: prints.preset, flakes: flakes.count, bulbs: tree.bulbs, ornaments: tree.ornaments, ...walk.player }),
    }
  }
  tick(0)
  timing.ready = performance.now()
  if (import.meta.env.DEV) console.info('timing', JSON.stringify({ world: Math.round(timing.world - timing.start), ready: Math.round(timing.ready - timing.start), baked }))
  document.body.dataset.ready = 'true'
  ui.ready()
  requestAnimationFrame(frame)
}

canvas.addEventListener('webglcontextlost', e => e.preventDefault())
canvas.addEventListener('webglcontextrestored', () => location.reload())
main().catch(error => {
  console.error(error)
  document.body.dataset.ready = 'error'
  $('enter').textContent = '没能打开小镇'
  $('boot-note').textContent = '需要支持 WebGL 2 的浏览器。请在系统浏览器里打开，或换台手机再试。'
})
export { viewpoints }
