import * as THREE from 'three'
import { random } from './batch.js'
import { cabins, firs, ground, lamps, postbox, snowman } from './plan.js'

export function woodland() {
  const rng = random(911)
  const trees = firs.map(([x, z, h, r]) => [x, ground(x, z) - 0.09, z, h, r])
  for (let i = 0; i < 55; i++) {
    const a = i / 55 * Math.PI * 2 + 0.05 * rng()
    const radius = 18 + rng() * 13
    const x = Math.cos(a) * radius, z = Math.sin(a) * radius + 2
    if (cabins.some(c => Math.hypot(c.x - x, c.z - z) < 5.9) ||
        Math.hypot(x + 5.45, z + 13.3) < 5) continue
    const h = 4 + rng() * 11
    trees.push([x, -0.1, z, h, h * (0.16 + rng() * 0.075)])
  }
  return trees
}

// Bake contact shade and broad pools of window light onto the terrain vertices.
// This costs no extra textures or per-pixel light loops, including during probe capture.
export function snowfield(m, trees) {
  const geo = new THREE.PlaneGeometry(2, 2, 206, 206).rotateX(-Math.PI / 2)
  const { position, uv } = geo.attributes
  const albedo = [], spill = []
  const lights = [...lamps.map(([x, z]) => [x, z, 0.105, 0.24]), [0, 0.3, 0.5, 0.105], [0, 2.5, 0.16, 0.79]]
  for (const site of cabins) {
    const { x, z, yaw, w, d } = site
    for (const sign of [-1, 1]) {
      lights.push([x + sign * Math.cos(yaw) * w * 0.33 + Math.sin(yaw) * (d / 2 + 0.43),
        z - sign * Math.sin(yaw) * w * 0.33 + Math.cos(yaw) * (d / 2 + 0.43), 0.49, 0.44])
    }
  }
  const shadows = [
    [0, 0, 2.2, 0.84], [...snowman, 0.64, 0.72], [...postbox, 0.46, 0.53],
    ...lamps.map(([x, z]) => [x, z, 0.36, 0.7]),
    ...trees.map(([x, , z, , r]) => [x, z, r, 0.63])
  ]
  const space = u => 15 * u + 38 * u ** 7
  const rng = random(4403)
  for (let i = 0; i < position.count; i++) {
    const x = space(position.getX(i)), z = space(position.getZ(i)) + 3
    const dist = Math.hypot(x, z - 2)
    let h = ground(x, z)
    let shade = 0.93 + rng() * 0.07, light = 0
    for (const [cx, cz, r, opacity] of shadows) {
      const d2 = ((cx - x) ** 2 + (cz - z) ** 2) / (r * r)
      if (d2 < 9) shade *= 1 - Math.exp(-1.24 * d2) * opacity
    }
    for (const [cx, cz, strength, falloff] of lights) {
      const d2 = (x - cx) ** 2 + (z - cz) ** 2
      if (d2 < 55) light += strength * Math.exp(-d2 * falloff)
    }
    if (dist > 18) h += (dist - 18) * (0.135 + 0.085 * Math.cos(x * 0.27) * Math.sin(z * 0.33))
    position.setXYZ(i, x, h, z)
    uv.setXY(i, x / m.snow.userData.tile, -z / m.snow.userData.tile)
    albedo.push(shade * 0.78, shade * 0.88, shade * 1.02)
    spill.push(light, light * 0.415, light * 0.113)
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(albedo, 3))
  geo.setAttribute('spill', new THREE.Float32BufferAttribute(spill, 3))
  geo.computeVertexNormals()
  const snow = m.snow.clone()
  snow.onBeforeCompile = shader => {
    shader.vertexShader = `attribute vec3 spill; varying vec3 vSpill;\n` +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpill = spill;')
    shader.fragmentShader = `varying vec3 vSpill;\n` +
      shader.fragmentShader.replace('#include <opaque_fragment>', /* glsl */`
        vec2 cell = floor(vMapUv * 950.0);
        float fleck = fract(52.982 * fract(dot(cell, vec2(0.06711056, 0.00583715))));
        float nearSnow = 1.0 - smoothstep(3.0, 8.0, length(vViewPosition));
        outgoingLight += vSpill * diffuseColor.rgb;
        outgoingLight += step(0.997, fleck) * nearSnow * 0.38 * (vec3(.6,.74,1.) + vSpill);
        #include <opaque_fragment>`)
  }
  const mesh = new THREE.Mesh(geo, snow)
  mesh.receiveShadow = true
  return mesh
}

function bootTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  const sole = new Path2D('M 25 101 C 10 4, 101 -21, 106 64 C 111 93, 94 123, 95 151 L 92 211 Q 90 243, 60 242 Q 24 240, 27 209 Q 36 153, 25 101')
  ctx.lineWidth = 12
  ctx.strokeStyle = 'rgba(222,241,255,.53)'
  ctx.shadowColor = '#203859'
  ctx.shadowBlur = 13
  ctx.stroke(sole)
  ctx.clip(sole)
  const gradient = ctx.createLinearGradient(12, 9, 82, 200)
  gradient.addColorStop(0, '#162745')
  gradient.addColorStop(0.5, '#6280a4')
  gradient.addColorStop(1, '#435b80')
  ctx.fillStyle = gradient
  ctx.fill(sole)
  ctx.strokeStyle = '#293f64'
  ctx.lineWidth = 8
  ctx.shadowBlur = 4
  for (let i = 34; i < 238; i += 23) {
    ctx.beginPath()
    ctx.moveTo(14, i - 12)
    ctx.lineTo(62, i + 4)
    ctx.lineTo(110, i - 12)
    ctx.stroke()
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return map
}

export function footprints() {
  const max = 88
  const mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.223, 0.38).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: bootTexture(), transparent: true, opacity: 0.71, depthWrite: false }),
    max
  )
  let next = 0
  mesh.count = 0
  mesh.frustumCulled = false
  function press(x, z, yaw, side) {
    const c = Math.cos(yaw + 0.115 * side), s = Math.sin(yaw + 0.115 * side)
    const dx = (ground(x + 0.11, z) - ground(x - 0.11, z)) / 0.22
    const dz = (ground(x, z + 0.11) - ground(x, z - 0.11)) / 0.22
    const matrix = new THREE.Matrix4().set(
      c, 0, -s, x,
      c * dx + s * dz, 1, c * dz - s * dx, ground(x, z) + 0.011,
      s, 0, c, z,
      0, 0, 0, 1
    )
    mesh.setMatrixAt(next++ % max, matrix)
    mesh.count = Math.min(max, next)
    mesh.instanceMatrix.needsUpdate = true
  }
  return { mesh, press }
}
