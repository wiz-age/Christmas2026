import * as THREE from 'three'
import { materials } from './materials.js'
import { createCabins } from './cabins.js'
import { createTree, createForest, needlesReady } from './evergreen.js'
import { cabins, postbox, viewpoint } from './plan.js'
import { woodland, snowfield, footprints } from './land.js'
import { atmosphere } from './sky.js'
import { square } from './square.js'
import { fireplace } from './hearth.js'
import { sign, loadLettering } from './sign.js'
import { lighting, attachAtlas, probeGrid } from './lighting.js'
import { createFilm } from './film.js'
import { weather } from './particles.js'
import { createWalker, bindWalk } from './walk.js'
import { audioControl } from './sound.js'

const dev = import.meta.env.DEV
const params = new URLSearchParams(location.search)
const review = dev && params.has('review')
const baking = dev && params.has('bake')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const mobile = matchMedia('(pointer: coarse)').matches

async function loadAtlas() {
  if (baking) return null
  const response = await fetch(import.meta.env.BASE_URL+'bounces.bin')
  if (!response.ok) throw Error(`光照贴图加载失败：${response.status}`)
  return response.arrayBuffer()
}

function hitTest(camera, fire, x, y) {
  const ray = new THREE.Raycaster()
  ray.setFromCamera(new THREE.Vector2(x/innerWidth*2-1, 1-y/innerHeight*2), camera)
  const boxes = [
    ['mail', [postbox[0], 1.07, postbox[1]], [1,1.48,1]],
    ['card', [0,1.1,2.55], [2.63,1.66,.35]],
    ['tree', [0,2.77,0], [4.08,4.74,4.08]],
    ['tree', [0,6.47,0], [1.65,3.28,1.65]],
    ['fire', fire, [1.78,2.4,1.78]]
  ]
  let closest = 18, name = ''
  for (const [id, center, size] of boxes) {
    const box = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(...center),new THREE.Vector3(...size))
    const p = ray.ray.intersectBox(box,new THREE.Vector3())
    if (p && p.distanceTo(camera.position) < closest) {
      closest = p.distanceTo(camera.position)
      name = id
    }
  }
  return name
}

export async function startScene(canvas, { card, enabled, onTap, joystick }) {
  const gl = canvas.getContext('webgl2', {
    alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance'
  })
  if (!gl?.getExtension('EXT_color_buffer_float')) throw Error('设备不支持 WebGL 2 浮点渲染')
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl })
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.info.autoReset = false
  const camera = new THREE.PerspectiveCamera(59, innerWidth/innerHeight, .075, 145)
  const scene = new THREE.Scene()
  scene.fog = new THREE.FogExp2(0x6084b0, .021)
  const [m, sky, bytes] = await Promise.all([materials(), atmosphere(), loadAtlas(), loadLettering(), needlesReady])
  const glows = [], trees = woodland()
  const houses = createCabins(m,glows,cabins)
  const fir = createTree(m,glows)
  const fire = fireplace(m,glows)
  const letter = sign(m,glows,card)
  const tracks = footprints()
  scene.add(sky.root, snowfield(m,trees), houses, createForest(m,trees), square(m,glows),
    fire.root, fir.root, letter.root, tracks.mesh)
  const lights = lighting(renderer,scene,mobile)
  const grid = probeGrid()
  scene.add(grid)
  if (import.meta.env.DEV && baking) {
    const { bake } = await import('./bake.js')
    window.baked = await bake(renderer,scene,grid,sky.root)
    return
  }
  attachAtlas(grid,bytes)
  const flakes = weather(glows, [...(houses.userData.chimneys || []),fire.smoke],mobile)
  scene.add(flakes.root)
  const film = createFilm(renderer,camera,lights.key,mobile)
  const audio = audioControl(fire.center)
  let preset = card ? 1 : 0
  let free = false, time = 3.6, pulse = 0, playing = !review
  let scale = 1, duration = 0, frames = 0, previous = 0
  const walker = createWalker(camera, viewpoint(preset,camera.aspect), (...args) => {
    tracks.press(...args)
    audio.step()
  }, reduced)
  const reset = bindWalk(canvas,walker,{
    enabled, joystick, onMove() { free = true },
    onTap(x,y) { onTap(hitTest(camera,fire.center,x,y)) }
  })
  canvas.addEventListener('pointermove', e => {
    if (!e.buttons && e.pointerType === 'mouse') {
      canvas.classList.toggle('hot',!!hitTest(camera,fire.center,e.clientX,e.clientY))
    }
  })
  function frame(dt = 0) {
    const moving = enabled()
    walker.update(moving ? dt : 0)
    if (!reduced.matches || review) time += dt
    pulse = Math.max(0,pulse - dt*.68)
    const strength = pulse*pulse
    sky.update(time)
    fir.update(time,strength)
    fire.update(time)
    flakes.update(time,strength)
    audio.update(walker.player)
    lights.follow(walker.player,strength)
    film.render(scene,time,dt)
  }
  function size(width,height) {
    camera.aspect = width/height
    camera.fov = camera.aspect < .9 ? 75 : 59
    camera.updateProjectionMatrix()
    film.resize(width,height)
  }
  function resize() {
    const cap = (mobile ? 1.32 : 2.65)*1e6
    const dpr = Math.min(devicePixelRatio, 2, Math.sqrt(cap/(innerWidth*innerHeight))) * scale
    size(Math.round(innerWidth*dpr),Math.round(innerHeight*dpr))
    if (!free) walker.set(viewpoint(preset,camera.aspect))
    frame()
  }
  function visit(index) {
    free = false
    preset = index
    reset()
    walker.set(viewpoint(preset,camera.aspect))
    film.resetExposure()
    frame()
  }
  function ring() {
    if (!reduced.matches) pulse = 1
    audio.ring()
  }
  function loop(now) {
    if (playing && !document.hidden) {
      const elapsed = previous ? (now-previous)/1000 : 0
      frame(Math.min(Math.max(elapsed,0),.08))
      if (!review && elapsed > 0 && elapsed < .4) {
        duration += elapsed
        frames++
        if (duration >= 2.65) {
          const fps = frames/duration
          const next = fps < 23 ? Math.max(.6,scale-.14) : fps > 47 ? Math.min(1,scale+.1) : scale
          if (scale !== next) {
            scale = next
            resize()
          }
          duration = frames = 0
        }
      }
    }
    previous = now
    requestAnimationFrame(loop)
  }
  window.addEventListener('resize', resize)
  resize()
  requestAnimationFrame(loop)

  // Copy the WebGL buffer before the compositor reclaims it. DOM controls never
  // enter the image. A portrait postcard uses a separate composition, then restores the walk.
  function photo(portrait = false) {
    const result = document.createElement('canvas')
    const old = { ...walker.player }
    if (portrait) {
      size(1080,1160)
      walker.set({ x: 0, z: 11.65, yaw: 0, pitch: .133 })
    }
    frame()
    result.width = canvas.width
    result.height = canvas.height
    result.getContext('2d').drawImage(canvas,0,0)
    if (portrait) {
      walker.set(old)
      resize()
    }
    return result
  }

  if (import.meta.env.DEV && review) {
    const { installReview } = await import('./review.js')
    installReview({ walker, grid, film, frame, renderer, camera, fire, letter, tracks,
      setClock(t, power) { time = t; pulse = power }, play(v) { playing = v },
      clock: () => time, size })
  }
  return {
    visit, ring, photo, stop: reset, audio: () => audio.toggle(walker.player),
    write(value) { letter.write(value); visit(1); ring() },
    nearSign() { return Math.hypot(walker.player.x, walker.player.z-2.5) < 4.8 }
  }
}
