import { board, cabins, fences, firs, ground, hearth, lamps, postbox, snowman } from './plan.js'

const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const obstacles = [
  [0, 0, 2.24], [...postbox, 0.38], [...snowman, 0.58],
  ...lamps.map(([x, z]) => [x, z, 0.16]),
  ...firs.map(([x, z, , r]) => [x, z, r * 0.79])
]

const walls = [
  ...cabins.map(c => ({ ...c, d: c.d + 1.36 })),
  { ...hearth, w: 3.05, d: 1.48 },
  { x: board.x, z: board.z, yaw: 0, w: board.w + 0.2, d: 0.33 }
].map(w => ({ ...w, c: Math.cos(w.yaw), s: Math.sin(w.yaw) }))

export function passable(x, z, radius = 0.27) {
  if (Math.abs(x) > 12 || z < -9 || z > 15) return false
  for (const [cx, cz, r] of obstacles) {
    if ((x - cx) ** 2 + (z - cz) ** 2 < (r + radius) ** 2) return false
  }
  for (const w of walls) {
    const dx = x - w.x, dz = z - w.z
    if (Math.abs(dx * w.c - dz * w.s) < w.w / 2 + radius &&
        Math.abs(dx * w.s + dz * w.c) < w.d / 2 + radius) return false
  }
  for (const [x1, z1, x2, z2] of fences) {
    const dx = x2 - x1, dz = z2 - z1
    const t = clamp(((x - x1) * dx + (z - z1) * dz) / (dx * dx + dz * dz), 0, 1)
    if ((x - x1 - dx * t) ** 2 + (z - z1 - dz * t) ** 2 < (radius + 0.12) ** 2) return false
  }
  return true
}

export function walk(p, dx, dz) {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.08))
  for (let i = 0; i < steps; i++) {
    if (passable(p.x + dx / steps, p.z)) p.x += dx / steps
    if (passable(p.x, p.z + dz / steps)) p.z += dz / steps
  }
}

export function createWalker(camera, pose, onStep, reduced) {
  const player = { ...pose }
  const keys = new Set()
  const stick = { x: 0, y: 0 }
  let distance = 0, stride = 0, bob = 0

  function look(dx, dy) {
    player.yaw += dx
    player.pitch = clamp(player.pitch - dy, -1.42, 1.44)
  }

  function update(dt) {
    const pressed = code => Number(keys.has(code))
    look((pressed('ArrowRight') - pressed('ArrowLeft')) * dt * 1.62,
      (pressed('ArrowDown') - pressed('ArrowUp')) * dt * 1.28)
    const forward = pressed('KeyW') - pressed('KeyS') + stick.y
    const right = pressed('KeyD') - pressed('KeyA') + stick.x
    const c = Math.cos(player.yaw), s = Math.sin(player.yaw)
    const scale = dt * 2.32 / Math.max(1, Math.hypot(forward, right))
    const { x, z } = player
    if (scale && (right || forward)) walk(player, (s * forward + c * right) * scale, (s * right - c * forward) * scale)
    const travel = Math.hypot(x - player.x, z - player.z)
    distance += travel
    if (distance >= 0.66) {
      distance -= 0.66
      const side = ++stride % 2 ? -1 : 1
      onStep(player.x + c * side * 0.1, player.z + s * side * 0.1, player.yaw, side)
    }
    bob += ((travel > 0 && !reduced.matches ? 1 : 0) - bob) * (1 - Math.exp(-dt * 10))
    const phase = (stride + distance / 0.66) * Math.PI
    camera.position.set(player.x, 1.61 + ground(player.x, player.z) + bob * 0.028 * Math.sin(phase * 2), player.z)
    camera.rotation.set(player.pitch, -player.yaw, bob * 0.007 * Math.sin(phase), 'YXZ')
    camera.updateMatrixWorld()
  }

  function stop() {
    keys.clear()
    stick.x = stick.y = bob = 0
  }

  function set(pose) {
    stop()
    distance = 0
    Object.assign(player, pose)
    update(0)
  }
  set(pose)
  return { player, keys, stick, set, look, update, stop }
}

export function bindWalk(canvas, walker, { enabled, onTap, onMove, joystick }) {
  let drag, thumb
  const controlKey = /^(Key[WASD]|Arrow(Left|Right|Up|Down))$/
  window.addEventListener('keydown', e => {
    if (!enabled() || e.metaKey || e.altKey || e.ctrlKey || !controlKey.test(e.code)) return
    e.preventDefault()
    walker.keys.add(e.code)
    onMove()
  })
  window.addEventListener('keyup', e => walker.keys.delete(e.code))
  window.addEventListener('blur', reset)
  document.addEventListener('visibilitychange', reset)
  document.addEventListener('pointerlockchange', reset)
  document.addEventListener('mousemove', e => {
    if (enabled() && document.pointerLockElement === canvas) {
      walker.look(e.movementX * 0.002, e.movementY * 0.002)
      onMove()
    }
  })
  canvas.addEventListener('dblclick', () => {
    if (enabled() && !matchMedia('(pointer:coarse)').matches) canvas.requestPointerLock?.()?.catch(() => {})
  })

  function reset() {
    drag = thumb = undefined
    joystick.hidden = true
    walker.stop()
  }
  canvas.addEventListener('pointerdown', e => {
    if (!enabled() || e.button !== 0 || document.pointerLockElement) return
    canvas.setPointerCapture(e.pointerId)
    const start = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 }
    if (e.pointerType !== 'mouse' && e.clientX < innerWidth * 0.44 && e.clientY > innerHeight * 0.39) {
      thumb = start
      joystick.style.left = `${e.clientX}px`
      joystick.style.top = `${e.clientY}px`
      joystick.firstElementChild.style.transform = 'none'
      joystick.hidden = false
    } else drag = start
  })
  canvas.addEventListener('pointermove', e => {
    if (!enabled()) return
    if (e.pointerId === thumb?.id) {
      const dx = e.clientX - thumb.x, dy = e.clientY - thumb.y
      thumb.moved = Math.max(thumb.moved, Math.hypot(dx, dy))
      if (thumb.moved < 5) return
      const len = Math.max(42, Math.hypot(dx, dy))
      walker.stick.x = dx / len
      walker.stick.y = -dy / len
      joystick.firstElementChild.style.transform = `translate(${dx * 28 / len}px,${dy * 28 / len}px)`
    } else if (e.pointerId === drag?.id) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y
      drag.moved += Math.hypot(dx, dy)
      const k = e.pointerType === 'mouse' ? 0.0034 : 0.005
      walker.look(dx * k, dy * k)
      drag.x = e.clientX
      drag.y = e.clientY
    } else return
    onMove()
  })
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, e => {
      const point = e.pointerId === drag?.id ? drag : e.pointerId === thumb?.id ? thumb : null
      if (!point) return
      if (point === thumb) {
        walker.stick.x = walker.stick.y = 0
        thumb = undefined
        joystick.hidden = true
      } else drag = undefined
      if (type === 'pointerup' && point.moved < 7 && enabled()) onTap(e.clientX, e.clientY)
    })
  }
  return reset
}
