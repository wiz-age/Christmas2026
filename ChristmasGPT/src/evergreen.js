import * as THREE from 'three'
import { Batch, random } from './batch.js'

const needles = new THREE.TextureLoader().load(import.meta.env.BASE_URL + 'surfaces/needles.webp')
needles.colorSpace = THREE.SRGBColorSpace
needles.anisotropy = 4
export const needlesReady = new Promise(resolve => {
  if (needles.image) resolve()
  else needles.addEventListener?.('load', resolve) || (needles.onUpdate = resolve)
  const tick = () => needles.image ? resolve() : setTimeout(tick, 30)
  tick()
})

const spray = new THREE.PlaneGeometry(1, 1)
const needleMat = new THREE.MeshStandardMaterial({
  map: needles, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.86, metalness: 0,
  color: 0xffffff, vertexColors: true
})
needleMat.userData.noShadow = false

const bulb = new THREE.SphereGeometry(1, 6, 4)
const warm = [5.4, 1.9, 0.28]
const ember = [4.2, 0.85, 0.16]

function card(batch, center, size, yaw, pitch, tint) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'))
  batch.geometry(needleMat, tint, spray, center, [size, size * 1.15, 1], q)
}

function bough(batch, rng, origin, dir, length, width, tint) {
  const steps = Math.max(3, Math.round(length / 0.22))
  const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize()
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const p = origin.clone().addScaledVector(dir, length * t)
    p.y -= t * t * 0.18 * length
    const s = width * (1.05 - t * 0.55) * (0.82 + rng() * 0.3)
    const yaw = Math.atan2(dir.x, dir.z) + (rng() - 0.5) * 0.7
    card(batch, p.toArray(), s, yaw, -0.35 - t * 0.4, tint)
    card(batch, [p.x + side.x * s * 0.18, p.y + 0.04, p.z + side.z * s * 0.18], s * 0.78, yaw + 1.2, -0.15, tint)
    if (t > 0.35 && rng() > 0.45) {
      batch.ball(snow, 0xf4f8ff, [p.x, p.y + s * 0.22, p.z], [s * 0.34, s * 0.12, s * 0.28], 6, 4)
    }
  }
}

function lightsAlong(batch, glows, points, rng) {
  for (let i = 0; i < points.length; i++) {
    const p = points[i]
    const tint = i % 7 === 3 ? ember : warm
    batch.geometry(light, tint, bulb, p, [0.028, 0.036, 0.028])
    if (i % 3 === 0) glows.push([...p, i % 7 === 3 ? 0xff7a32 : 0xffb24a, 0.34, 0.72])
    if (rng() > 0.72) {
      const c = rng() > 0.5 ? 0xc41624 : 0xe0b14a
      batch.ball(paint, c, [p[0], p[1] - 0.08, p[2]], [0.055, 0.062, 0.055], 8, 6)
    }
  }
}

let snow, light, paint, timber, brass

export function createTree(m, glows) {
  snow = m.snow
  light = m.light
  paint = m.paint
  timber = m.timber
  brass = m.brass
  const batch = new Batch()
  const rng = random(241225)
  batch.rod(timber, 0x6a3b22, [0, 0.02, 0], [0, 1.15, 0], 0.2, 10, 0.13)
  batch.rod(timber, 0x5a311c, [0, 1.05, 0], [0, 7.15, 0], 0.12, 8, 0.035)

  const bulbs = []
  for (let ring = 0; ring < 16; ring++) {
    const t = ring / 15
    const y = 0.68 + t * 6.2
    const reach = 2.48 * (1 - t) ** 0.78 + 0.16
    const n = Math.max(8, Math.round(18 - t * 8))
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + ring * 0.37
      const dir = new THREE.Vector3(Math.sin(a), 0.18 - t * 0.08, Math.cos(a)).normalize()
      const root = new THREE.Vector3(Math.sin(a) * 0.08, y, Math.cos(a) * 0.08)
      // Leave the sign and the walking lane in front of the trunk.
      const front = Math.cos(a) > 0.55 && y < 2.05
      const len = front ? reach * 0.42 : reach * (0.86 + rng() * 0.16)
      const tint = [0.34 + rng() * 0.12, 0.5 + rng() * 0.12, 0.32 + rng() * 0.08]
      bough(batch, rng, root, dir, len, 0.55 + (1 - t) * 0.28, tint)
      if (!front && ring % 1 === 0) {
        const tip = root.clone().addScaledVector(dir, len * 0.72)
        tip.y -= 0.08
        bulbs.push(tip.toArray())
      }
    }
  }
  lightsAlong(batch, glows, bulbs, rng)

  // Gold star, readable from the square.
  const star = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.16 : 0.4
    const a = -Math.PI / 2 + i * Math.PI / 5
    const x = Math.cos(a) * r, y = Math.sin(a) * r
    if (i) star.lineTo(x, y)
    else star.moveTo(x, y)
  }
  const starGeo = new THREE.ExtrudeGeometry(star, { depth: 0.08, bevelEnabled: false })
  starGeo.translate(0, 0, -0.04)
  batch.geometry(brass, 0xffe2a0, starGeo, [0, 7.58, 0], [1.55, 1.55, 1.4])
  batch.ball(light, [6.2, 3.4, 0.7], [0, 7.58, 0.06], [0.09, 0.09, 0.09], 8, 6)
  glows.push([0, 7.58, 0.1, 0xffd27a, 1.7, 1.25])

  const gifts = [
    [-1.15, 0.28, 0.55, 0.46, 0.42, 0.4, 0xb4232c],
    [-0.72, 0.22, 1.15, 0.34, 0.3, 0.32, 0x1e4d78],
    [1.05, 0.26, 0.7, 0.42, 0.38, 0.36, 0xc9a15a],
    [1.35, 0.18, 1.2, 0.3, 0.26, 0.28, 0x8d2430],
    [-1.45, 0.2, 1.05, 0.32, 0.28, 0.3, 0x245c45]
  ]
  for (const [x, y, z, w, h, d, color] of gifts) {
    batch.box(paint, color, [x, y, z], [w, h, d], [0, rng() * 0.6, 0])
    batch.box(brass, 0xf0d08a, [x, y, z], [0.05, h + 0.01, d + 0.01])
    batch.box(brass, 0xf0d08a, [x, y + h / 2, z], [w + 0.02, 0.03, 0.07])
  }

  const root = batch.finish()
  root.name = 'Christmas tree'
  return {
    root,
    update(t, pulse) {
      root.rotation.z = Math.sin(t * 0.35) * 0.004
      root.rotation.x = Math.sin(t * 0.27 + 1.2) * 0.003
      needleMat.emissive.setRGB(0.04 + pulse * 0.08, 0.02 + pulse * 0.03, 0.01)
    }
  }
}

export function createForest(m, trees) {
  snow = m.snow
  timber = m.timber
  light = m.light
  paint = m.paint
  brass = m.brass
  const batch = new Batch()
  const rng = random(77)
  for (const [x, y, z, height, radius] of trees) {
    const trunk = Math.max(0.08, radius * 0.08)
    batch.rod(timber, 0x5c3824, [x, y, z], [x, y + height * 0.86, z], trunk, 6, trunk * 0.35)
    const rings = Math.max(5, Math.round(height * 1.15))
    for (let ring = 0; ring < rings; ring++) {
      const t = ring / (rings - 1)
      const yy = y + 0.45 + t * height * 0.78
      const reach = radius * (1 - t) ** 0.75
      const n = 5 + (ring % 2)
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2 + ring * 0.5 + rng() * 0.2
        const s = reach * (0.72 + rng() * 0.3)
        const px = x + Math.sin(a) * reach * 0.35
        const pz = z + Math.cos(a) * reach * 0.35
        card(batch, [px, yy, pz], s, a, -0.4, [0.5, 0.66, 0.48])
        if (rng() > 0.55) batch.ball(snow, 0xeef5ff, [px, yy + s * 0.18, pz], [s * 0.28, s * 0.1, s * 0.24], 5, 3)
      }
    }
    batch.ball(snow, 0xf7fbff, [x, y + height * 0.9, z], [radius * 0.22, radius * 0.1, radius * 0.22], 6, 4)
  }
  const root = batch.finish()
  root.name = 'Spruce forest'
  return root
}
