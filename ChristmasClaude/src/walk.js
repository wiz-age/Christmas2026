import { MathUtils, Vector2 } from 'three'
import { EYE, canStand, floor, indoors, viewpoints } from './layout.js'

const { damp, clamp } = MathUtils
const { cos, sin, hypot, PI, max } = Math

export function walker(canvas, camera, stick, onStep) {
  const held = new Set(), pad = new Vector2(), speed = new Vector2()
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const player = { x: 0, z: 0, yaw: 0, pitch: 0, stride: 0, speed: 0, inside: false }
  const look = { yaw: 0, pitch: 0 }
  let foot = 0, roll = 0, elapsed = 0, drag = null, joystick = null, lastStep = 0, side = 1, glide = null
  const locked = () => document.pointerLockElement === canvas
  const typing = () => /INPUT|TEXTAREA/.test(document.activeElement?.tagName ?? '')

  const reset = () => {
    held.clear()
    pad.set(0, 0)
    drag = joystick = null
    stick.hidden = true
  }
  addEventListener('blur', reset)
  document.addEventListener('visibilitychange', reset)
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || typing()) return
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault()
    held.add(e.code)
    if (/^(Key[WASD]|Arrow)/.test(e.code)) glide = null
  })
  addEventListener('keyup', e => held.delete(e.code))
  const turn = (dx, dy, k) => {
    look.yaw -= dx * k
    look.pitch = clamp(look.pitch - dy * k, -1.3, 1.3)
  }
  canvas.addEventListener('pointerdown', e => {
    canvas.focus({ preventScroll: true })
    if (e.button !== 0 || locked()) return
    canvas.setPointerCapture(e.pointerId)
    glide = null
    const touch = e.pointerType === 'touch', input = { id: e.pointerId, x: e.clientX, y: e.clientY, touch, length: 0 }
    if (touch && !joystick && e.clientX < innerWidth * .45 && e.clientY > innerHeight * .4) {
      joystick = input
      stick.style.left = `${input.x}px`
      stick.style.top = `${input.y}px`
      stick.firstElementChild.style.transform = ''
      stick.hidden = false
    } else drag = input
  })
  document.addEventListener('mousemove', e => { if (locked()) turn(e.movementX, e.movementY, .0021) })
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId === joystick?.id) {
      pad.set(e.clientX - joystick.x, joystick.y - e.clientY).multiplyScalar(1 / 46).clampLength(0, 1)
      stick.firstElementChild.style.transform = `translate(${pad.x * 33}px,${-pad.y * 33}px)`
    } else if (e.pointerId === drag?.id) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y
      drag.length += hypot(dx, dy)
      Object.assign(drag, { x: e.clientX, y: e.clientY })
      turn(dx, dy, drag.touch ? .0052 : .0035)
    }
  })
  const release = e => {
    if (e.pointerId === joystick?.id) { joystick = null; pad.set(0, 0); stick.hidden = true }
    if (e.pointerId === drag?.id) {
      if (drag.length < 4 && !drag.touch && e.type === 'pointerup') canvas.requestPointerLock?.()?.catch?.(() => {})
      drag = null
    }
  }
  canvas.addEventListener('pointercancel', release)
  canvas.addEventListener('pointerup', release)
  canvas.addEventListener('contextmenu', e => e.preventDefault())
  document.addEventListener('pointerlockchange', () => { document.body.classList.toggle('locked', locked()); reset() })

  const key = code => Number(held.has(code))
  // 竖屏拉大视角，保证手机上树尖和灯牌同时在画里。
  const fov = () => clamp(54 + (1.6 - camera.aspect) * 19, 50, 74)

  function setView(preset) {
    const v = typeof preset === 'number' ? viewpoints[preset] : preset
    Object.assign(player, { x: v.x, z: v.z, yaw: v.yaw, pitch: v.pitch, speed: 0, inside: indoors(v.x, v.z) })
    Object.assign(look, { yaw: v.yaw, pitch: v.pitch })
    foot = floor(v.x, v.z)
    roll = 0
    lastStep = player.stride
    speed.set(0, 0)
    glide = null
    reset()
    camera.fov = fov()
    camera.updateProjectionMatrix()
    camera.position.set(v.x, foot + EYE, v.z)
    camera.rotation.set(v.pitch, v.yaw, 0, 'YXZ')
  }
  // 收到贺卡的人不一定会玩 WASD，开场自动沿雪街走向圣诞树，动一下就交还控制。
  const walkTo = (x, z, pitch) => { if (!reduced.matches) glide = { x, z, pitch } }

  function update(dt) {
    elapsed += dt
    const motion = reduced.matches ? 0 : 1, run = key('ShiftLeft') || key('ShiftRight') || pad.length() > .97
    let forward = key('KeyW') - key('KeyS') + pad.y, strafe = key('KeyD') - key('KeyA') + pad.x
    turn(key('ArrowRight') - key('ArrowLeft'), key('ArrowDown') - key('ArrowUp'), dt * 1.5)
    if (forward || strafe) glide = null
    if (glide) {
      const dx = glide.x - player.x, dz = glide.z - player.z, d = hypot(dx, dz)
      if (d < .4) glide = null
      else {
        const goal = Math.atan2(-dx, -dz), delta = Math.atan2(sin(goal - look.yaw), cos(goal - look.yaw))
        look.yaw += delta * (1 - Math.exp(-1.2 * dt))
        look.pitch = damp(look.pitch, glide.pitch, .7, dt)
        forward = Math.min(1, .35 + d * .5)
      }
    }
    const diff = look.yaw - player.yaw
    player.yaw = damp(player.yaw, look.yaw, 26, dt)
    player.pitch = damp(player.pitch, look.pitch, 26, dt)
    const yaw = player.yaw, k = (run ? 3.7 : 1.9) / max(1, hypot(forward, strafe))
    speed.x = damp(speed.x, (strafe * cos(yaw) - forward * sin(yaw)) * k, 9, dt)
    speed.y = damp(speed.y, (-forward * cos(yaw) - strafe * sin(yaw)) * k, 9, dt)
    const dx = speed.x * dt, dz = speed.y * dt
    const okX = canStand(player.x + dx, player.z)
    if (okX) player.x += dx
    const okZ = canStand(player.x, player.z + dz)
    if (okZ) player.z += dz
    const travel = hypot(okX ? dx : 0, okZ ? dz : 0)
    player.speed = damp(player.speed, travel / max(.0001, dt), 12, dt)
    player.stride += travel * (run ? 3.3 : 4.3)
    player.inside = indoors(player.x, player.z)
    if (player.stride - lastStep > PI) {
      lastStep = player.stride
      side = -side
      const course = Math.atan2(-speed.x, -speed.y)
      onStep(player.x + cos(course) * .11 * side, player.z - sin(course) * .11 * side, course + side * -.09, side, player.inside)
    }
    const p = player.stride, sway = motion * Math.min(1.35, player.speed / 1.9)
    foot = damp(foot, floor(player.x, player.z), 13, dt)
    roll = damp(roll, clamp(diff * .09 - strafe * .013, -.04, .04), 8, dt)
    const breath = sin(elapsed * 1.4) * .006 * motion, shift = sin(p) * sway * .026
    camera.position.set(player.x + cos(yaw) * shift, foot + EYE + .028 * sin(2 * p) * sway + breath, player.z - sin(yaw) * shift)
    camera.rotation.set(player.pitch + sway * .0046 * sin(p * 2 + .5) + breath * .12, yaw + sway * sin(p + .4) * .004, roll * motion + sway * .0065 * sin(p), 'YXZ')
    camera.fov = damp(camera.fov, fov() + sway * 1.2, 7, dt)
    camera.updateProjectionMatrix()
  }
  setView(0)
  return { player, setView, update, walkTo, gliding: () => Boolean(glide) }
}
