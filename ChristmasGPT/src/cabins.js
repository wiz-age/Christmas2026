import * as THREE from 'three'
import { Batch, random } from './batch.js'

const TAU = Math.PI * 2
const sides = [-1, 1]
const jewel = new THREE.OctahedronGeometry(1)
const bulb = new THREE.IcosahedronGeometry(1)
const drift = new THREE.SphereGeometry(1, 8, 4)
const fir = [0x1c4937, 0x20402f, 0x315942]
const oak = 0x997456
const shadow = 0x5c3927
const iron = 0x423931

function surface(vertices, triangles, tints) {
  const mesh = new THREE.BufferGeometry()
  mesh.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  if (tints) mesh.setAttribute('color', new THREE.Float32BufferAttribute(tints, 3))
  return mesh.setIndex(triangles)
}

// A hewn log face. The recessed lips keep shadows in the joints even in soft skylight.
const plank = surface([
  -0.5, -0.5, -1, 0.5, -0.5, -1,
  -0.5, -0.41, -0.08, 0.5, -0.41, -0.08,
  -0.5, 0.36, 0, 0.5, 0.36, 0,
  -0.5, 0.5, -1, 0.5, 0.5, -1
], [0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5, 4, 5, 6, 6, 5, 7],
[0.39, 0.91, 1, 0.62].flatMap(v => Array(6).fill(v)))

// All sides use +Z as their outward normal. Bake each local frame straight into
// the common batch, including the world-space positions of the sprites and flues.
function frame(scene, x, z, yaw) {
  const { batch, glows } = scene
  const c = Math.cos(yaw), s = Math.sin(yaw)
  const point = ([u, y, v]) => [x + u * c + v * s, y, z - u * s + v * c]
  const rotation = roll => new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, roll))
  const base = rotation(0)
  const box = (mat, tint, at, size, roll) =>
    batch.box(mat, tint, point(at), size, roll ? rotation(roll) : base)
  return {
    box, point,
    side(turns, offset = 0) {
      const a = yaw + turns * Math.PI / 2
      return frame(scene, x + Math.sin(a) * offset, z + Math.cos(a) * offset, a)
    },
    shape(mat, tint, geo, at = [0, 0, 0], size, roll) {
      batch.geometry(mat, tint, geo, point(at), size, roll ? rotation(roll) : base)
    },
    rod(mat, tint, a, b, radius, n = 6, endRadius = radius) {
      batch.rod(mat, tint, point(a), point(b), radius, n, endRadius)
    },
    beam(mat, tint, [x0, y0], [x1, y1], depth, height, thickness) {
      const dx = x1 - x0, dy = y1 - y0
      box(mat, tint, [(x0 + x1) / 2, (y0 + y1) / 2, depth],
        [Math.hypot(dx, dy), height, thickness], Math.atan2(dy, dx))
    },
    glow(at, color, size, power) {
      glows.push([...point(at), color, size, power])
    }
  }
}

function roomMaterial(m) {
  const material = m.light.clone()
  material.name = 'Frosted windows'
  if (m.windows) material.map = m.windows
  else if (typeof document !== 'undefined') {
    material.map = new THREE.TextureLoader().load(import.meta.env.BASE_URL + 'surfaces/windows.webp')
    material.map.colorSpace = THREE.SRGBColorSpace
    material.map.anisotropy = 4
  }
  return material
}

function glass(tile, aspect) {
  const plane = new THREE.PlaneGeometry()
  const uv = plane.attributes.uv
  const col = tile % 4, row = Math.floor(tile / 4)
  // Crop wide windows and keep a gutter within each tile for mipmapping.
  for (let i = 0; i < uv.count; i++) {
    const u = (uv.getX(i) - 0.5) * Math.min(0.965, aspect * 1.12)
    const v = (uv.getY(i) - 0.5) * Math.min(0.965, 1.12 / aspect)
    uv.setXY(i, (col + 0.5 + u) / 4, 1 - (row + 0.5 - v) / 3)
  }
  return plane
}

// Recess the luminous pane behind real reveals and two depths of mullions.
function windowBay(h, wall, [x, y, w, height], cols, rows, power, tile) {
  const { m, rng, rooms, trim } = h
  const top = y + height / 2, sill = y - height / 2
  const small = height < 0.7
  const jamb = small ? 0.045 : 0.082
  wall.box(m.timber, shadow, [x, y, 0.021], [w + 2.8 * jamb, height + 2.8 * jamb, 0.099])
  wall.box(m.glass, 0xebefff, [x, y, 0.068], [w + 0.035, height + 0.035, 0.029])
  if (power) {
    const heat = 0.83 + rng() * 0.32
    // windows.webp averages ≈0.44 in linear space. Headless geometry checks
    // without textures use the corresponding mean radiance.
    const tint = rooms.map ? [4.29, 1.47 * heat, 0.26 * heat ** 2] : [2, 0.63 * heat, 0.1 * heat ** 2]
    wall.shape(rooms, tint.map(v => v * power), glass(tile ?? Math.floor(rng() * 12), w / height),
      [x, y, 0.084], [w, height, 1])
    if (power > 0.75 && !small) wall.glow([x, y, 0.16], 0xff9a3c, w + 0.36, power * 0.13)
  }
  for (const sign of sides) {
    wall.box(m.paint, trim, [x + sign * (w + jamb) / 2, y, 0.096], [jamb, height + 2 * jamb, 0.096])
    wall.box(m.paint, trim, [x, y + sign * (height + jamb) / 2, 0.098], [w, jamb, 0.101])
  }
  for (let i = 1; i < cols; i++) {
    const main = i * 2 === cols && !small
    wall.box(m.timber, main ? oak : 0xc3a580, [x + w * (i / cols - 0.5), y, 0.106],
      [main ? 0.062 : 0.03, height, main ? 0.072 : 0.042])
  }
  for (let j = 1; j < rows; j++) {
    wall.box(m.timber, 0xcbb090, [x, y + height * (j / rows - 0.5), 0.102], [w, 0.031, 0.043])
  }
  if (small) return
  wall.box(m.timber, oak, [x, sill - 0.105, 0.11], [w + 0.32, 0.087, 0.222])
  wall.box(m.timber, oak, [x, top + 0.106, 0.08], [w + 0.29, 0.074, 0.203])
  wall.shape(m.snow, 0xe0edfa, drift, [x - 0.023, sill - 0.046, 0.18], [w * 0.56, 0.06, 0.064])
  if (h.near) wall.shape(m.snow, 0xe2ecfc, drift, [x + 0.068, top + 0.15, 0.115], [w * 0.51, 0.049, 0.081])
}

function lights(h, wall, a, b, spacing, haloStep = 0) {
  const { rng, m } = h
  const n = Math.round(Math.hypot(...a.map((v, i) => b[i] - v)) / spacing)
  wall.rod(m.iron, iron, a, b, 0.011, 5)
  for (let i = 0; i < n; i++) {
    const p = a.map((v, j) => v + (b[j] - v) * (i + 0.5) / n)
    p[1] -= 0.022 + rng() * 0.012
    const cool = i % h.period === 1
    const value = 0.79 + rng() * 0.3
    const tint = cool ? [3.12, 3.02, 2.47] : [5, 2, 0.38]
    wall.shape(m.light, tint.map(v => v * value), h.near ? bulb : jewel, p, [0.032, 0.041, 0.032])
    if (haloStep && i % haloStep === 2) {
      wall.glow(p, cool ? 0xc8e5ff : 0xffba64, 0.25, 0.26 * value)
    }
  }
}

// A continuous snow blanket across both pitches. Walk its perimeter four
// times to round the cornice under itself; wind and runoff vary the lip depth.
function snowRoof(h, house, halfWidth, back, front) {
  const { m, rng, ridge, pitch, near } = h
  const nx = near ? 22 : 16, nz = near ? 24 : 15
  const vertices = [], triangles = [], colors = [], rim = []
  const phase = TAU * rng(), depth = 0.36 + 0.085 * rng()
  for (let j = 0; j <= nz; j++) {
    const z = back + (front - back) * j / nz
    for (let i = 0; i <= nx; i++) {
      const x = halfWidth * (i * 2 / nx - 1)
      const deck = ridge - pitch * Math.hypot(x, 0.105)
      const wave = 0.032 * Math.sin(3 * x + 1.4 * z + phase) + 0.023 * Math.sin(2.8 * z - x)
      vertices.push(x, deck + depth + wave + rng() * 0.023, z)
      colors.push(1, 1, 1)
      const k = j * (nx + 1) + i
      if (i < nx && j < nz) triangles.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2)
    }
  }
  for (let j = 0; j < nz; j++) rim.push(j * (nx + 1))
  for (let i = 0; i < nx; i++) rim.push(nz * (nx + 1) + i)
  for (let j = nz; j > 0; j--) rim.push(j * (nx + 1) + nx)
  for (let i = nx; i > 0; i--) rim.push(i)
  const drips = rim.map(() => 0.025 + 0.11 * rng() ** 2)
  let prev = rim
  for (const [out, height, shade] of [[0.087, 0.86, 1], [0.142, 0.5, 0.94], [0.115, 0.19, 0.81], [-0.014, 0.13, 0.71]]) {
    const ring = rim.map((k, i) => {
      const x = vertices[3 * k], z = vertices[3 * k + 2]
      const dx = Math.abs(x) > halfWidth - 0.001 ? Math.sign(x) : 0
      const dz = z < back + 0.001 ? -1 : z > front - 0.001 ? 1 : 0
      const delta = out * (0.95 + rng() * 0.12) / Math.hypot(dx, dz)
      const y = vertices[3 * k + 1] - (depth + drips[i]) * (1 - height)
      vertices.push(x + dx * delta, y, z + dz * delta)
      colors.push(shade, shade, shade)
      return vertices.length / 3 - 1
    })
    for (let i = 0; i < rim.length; i++) {
      const j = (i + 1) % rim.length
      triangles.push(prev[i], ring[i], prev[j], prev[j], ring[i], ring[j])
    }
    prev = ring
  }
  house.shape(m.snow, 0xffffff, surface(vertices, triangles, colors))
}

function chimney(h, house) {
  const { rng, m, pitch, ridge } = h
  const x = h.stack * (0.76 + rng() * 0.38), z = h.d * (rng() * 0.41 - 0.31)
  const bottom = ridge - Math.abs(x) * pitch - 0.42
  const cap = ridge + 0.39 + rng() * 0.36
  house.box(m.stone, 0xa78670, [x, (cap + bottom) / 2, z], [0.58, cap - bottom, 0.63])
  house.box(m.stone, 0x966957, [x, cap - 0.17, z], [0.65, 0.11, 0.7])
  house.box(m.iron, iron, [x, cap - 0.038, z], [0.74, 0.09, 0.79])
  house.box(m.snow, 0xe3effa, [x, cap + 0.033, z], [0.72, 0.079, 0.77])
  for (const sign of sides) {
    house.shape(m.snow, 0xf0f5ff, drift, [x + 0.18 * sign, cap + 0.072, z + (rng() - 0.5) * 0.08],
      [0.24, 0.088 + rng() * 0.05, 0.432])
  }
  house.rod(m.iron, iron, [x, cap, z], [x, cap + 0.265, z], 0.153, 12)
  house.rod(m.iron, 0x292422, [x, cap + 0.218, z], [x, cap + 0.28, z], 0.179, 12)
  h.chimneys.push(house.point([x, cap + 0.28, z]))
}

function roof(h, house) {
  const { m, d, w, pitch, ridge, near, rng } = h
  const e = w / 2 + 0.41
  const edgeY = ridge - e * pitch, back = -d / 2 - 0.33, front = d / 2 + 0.536
  const depth = front - back, center = (front + back) / 2
  for (const sign of sides) {
    const x = sign * e
    house.beam(m.timber, oak, [0, ridge], [x, edgeY], center, 0.177, depth)
    house.box(m.timber, oak, [x, edgeY - 0.082, center], [0.145, 0.205, depth])
    for (let i = 0; i <= 9; i++) {
      const z = back + 0.21 + (depth - 0.42) * i / 9
      house.beam(m.timber, oak, [x - sign * 0.58, edgeY + 0.58 * pitch - 0.16],
        [x - sign * 0.046, edgeY + 0.046 * pitch - 0.16], z, 0.143, 0.12)
    }
    for (const end of sides) {
      const z = end > 0 ? front : back
      house.beam(m.timber, oak, [0, ridge - 0.064], [x, edgeY - 0.064], z, 0.24, 0.114)
      house.beam(m.paint, h.trim, [0, ridge - 0.144], [x, edgeY - 0.144], z + end * 0.057, 0.044, 0.025)
    }
    lights(h, house, [0, ridge - 0.085, front + 0.09], [x, edgeY - 0.085, front + 0.09], 0.209, 7)
    lights(h, house, [x + sign * 0.09, edgeY - 0.11, back],
      [x + sign * 0.09, edgeY - 0.11, front], near ? 0.244 : 0.31)
    if (near) {
      for (let i = 0; i < 15; i++) {
        const u = rng() * x, z = front + 0.115
        const y = ridge - Math.abs(u) * pitch + 0.13
        house.rod(m.paint, 0xb3d4e6, [u, y, z], [u, y - 0.13 - rng() ** 2 * 0.26, z],
          0.016 + rng() * 0.022, 4, 0)
      }
    }
  }
  snowRoof(h, house, e, back, front)
  chimney(h, house)
}

function wreath(h, wall, x, y) {
  const { m, rng } = h
  const n = h.near ? 32 : 18
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU, r = 0.223 + 0.034 * rng()
    const u = x + r * Math.cos(a), v = y + r * Math.sin(a)
    wall.shape(m.paint, fir[i % 3], jewel, [u, v, 0.154], [0.106, 0.112, 0.071], a + 0.7)
    if (i % 3 === 1) wall.shape(m.paint, 0xc52124, bulb, [u, v, 0.211], [0.031, 0.032, 0.03])
  }
  for (const sign of sides) {
    wall.shape(m.paint, 0xb62227, jewel, [x + sign * 0.067, y + 0.225, 0.219], [0.094, 0.068, 0.043], sign * 0.31)
    wall.box(m.paint, 0x991921, [x + sign * 0.046, y + 0.165, 0.208], [0.057, 0.15, 0.021], sign * 0.48)
  }
}

function entrance(h, front, x) {
  const { m, accent, trim, near } = h
  front.box(m.timber, shadow, [x, 1.356, 0.021], [1.29, 2.31, 0.12])
  for (let i = -3; i <= 3; i++) {
    front.box(m.paint, accent, [x + i * 0.146, 1.351, 0.074], [0.141, 2.084, 0.046])
  }
  for (const sign of sides) {
    front.box(m.paint, trim, [x + sign * 0.579, 1.34, 0.094], [0.11, 2.25, 0.138])
    front.box(m.timber, oak, [x, 0.693 + 0.244 * sign, 0.106], [0.923, 0.071, 0.045])
  }
  front.box(m.paint, trim, [x, 2.448, 0.1], [1.37, 0.117, 0.161])
  front.box(m.iron, iron, [x + 0.411, 1.239, 0.115], [0.089, 0.245, 0.04])
  front.rod(m.brass, 0xffd690, [x + 0.413, 1.288, 0.163], [x + 0.267, 1.288, 0.163], 0.025)
  windowBay(h, front.side(0, 0.078), [x, 2.031, 0.748, 0.492], 3, 2, 0.62)
  wreath(h, front, x, 1.342)
  front.box(m.stone, 0xc5b7a8, [x, 0.032, 0.411], [1.77, 0.247, 0.552])
  front.box(m.timber, oak, [x, 0.227, 0.213], [1.57, 0.16, 0.444])
  for (const sign of sides) {
    front.shape(m.snow, 0xe7effc, drift, [x + sign * 0.694, 0.164, 0.539], [0.203, 0.067, 0.141])
  }
  if (near) {
    const u = x + (x > 0 ? -0.82 : 0.82)
    front.box(m.iron, iron, [u, 1.99, 0.082], [0.106, 0.31, 0.172])
    front.box(m.light, [2.96, 1.09, 0.24], [u, 1.995, 0.193], [0.14, 0.219, 0.128])
    for (const sign of sides) {
      front.box(m.iron, iron, [u, 1.995 + sign * 0.126, 0.188], [0.197, 0.044, 0.19])
      front.box(m.iron, iron, [u + sign * 0.061, 1.995, 0.256], [0.012, 0.258, 0.013])
    }
    front.glow([u, 2, 0.29], 0xffb350, 0.59, 0.53)
  }
}

function porch(h, wall, doorX) {
  const { m, w, eave, near, rng } = h
  const span = w / 2 - 0.261, beam = eave - 0.158
  wall.box(m.timber, oak, [0, beam, 0.41], [w + 0.041, 0.196, 0.195])
  for (const sign of sides) {
    const x = sign * span
    wall.box(m.stone, 0xc5b4aa, [x, 0.091, 0.413], [0.284, 0.422, 0.282])
    wall.box(m.timber, 0xc99973, [x, beam / 2 + 0.094, 0.412], [0.175, beam - 0.164, 0.184])
    wall.box(m.paint, h.trim, [x, 0.363, 0.412], [0.204, 0.149, 0.209])
    wall.beam(m.timber, 0xbe9974, [x, beam - 0.648], [x - 0.666 * sign, beam], 0.409, 0.128, 0.143)
    wall.beam(m.timber, oak, [x, beam], [x, eave + h.pitch * 0.263], 0.41, 0.168, 0.171)
    const rail = Math.abs(doorX - x) - 0.947
    if (rail > 0.72 && h.railing) {
      const u = x - sign * rail / 2
      wall.box(m.timber, oak, [u, 0.288, 0.414], [rail, 0.15, 0.155])
      wall.box(m.timber, oak, [u, 0.918, 0.414], [rail, 0.085, 0.138])
      wall.shape(m.snow, 0xeaf3ff, drift, [u, 0.96, 0.414], [rail * 0.52, 0.077, 0.102])
      const count = Math.ceil(rail / 0.252)
      for (let j = 1; j <= count; j++) {
        wall.box(m.timber, 0xc6a17d, [x - sign * j / count * rail, 0.609, 0.414],
          [j === count ? 0.126 : 0.061, 0.592, 0.081])
      }
    }
  }
  if (!near) return
  const n = 51
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = (t - 0.5) * (w - 0.49)
    const y = beam - 0.11 - 0.203 * Math.abs(Math.sin(3 * Math.PI * t))
    wall.shape(m.paint, fir[i % 3], jewel, [x, y, 0.484],
      [0.156, 0.077 + 0.05 * rng(), 0.077], rng() - 0.5)
    if (i % 5 === 2) wall.shape(m.paint, 0xb01c26, bulb, [x, y - 0.036, 0.546], [0.043, 0.046, 0.041])
  }
}

function facade(h, front) {
  const { m, w, eave, ridge, layout, accent, id } = h
  const doorX = layout * w * 0.284
  entrance(h, front, doorX)
  porch(h, front, doorX)
  if (layout === 0) {
    windowBay(h, front, [-w * 0.301, 1.633, 1.24, 1.307], 4, 3, 1, (id + 2) % 12)
    windowBay(h, front, [w * 0.301, 1.633, 1.24, 1.307], 4, 3, 0.91, (id + 1) % 12)
  } else if (layout < 0) {
    windowBay(h, front, [w * 0.137, 1.663, w * 0.437, 1.385], 6, 3, 1.06, id === 1 ? 0 : 10)
  } else {
    windowBay(h, front, [-1.57, 1.685, 0.951, 1.328], 2, 3, 0.74)
    windowBay(h, front, [-0.092, 1.685, 0.951, 1.328], 2, 3, 1)
  }
  const upper = eave + (ridge - eave) * 0.285
  if (id % 3 === 1) {
    for (const sign of sides) windowBay(h, front, [sign * 0.488, upper, 0.688, 0.906], 2, 3, 0.68)
  } else {
    windowBay(h, front, [0, upper, layout ? 1.069 : 1.57, 0.821], layout ? 3 : 4, 2, 0.86, 3 + id % 9)
  }
  front.box(m.timber, oak, [0, (upper + ridge + 0.508) / 2, 0.069], [0.153, ridge - upper - 0.508, 0.144])
  for (const sign of sides) {
    front.beam(m.timber, oak, [sign * 1.09, eave], [sign * 1.746, eave + 0.658], 0.069, 0.145, 0.121)
    if (layout === 0) front.box(m.paint, accent, [sign * 1.037, upper, 0.079], [0.243, 0.949, 0.087])
  }
}

function shell(h, house) {
  const { m, w, d, eave, ridge, rng } = h
  const color = new THREE.Color(h.color).lerp(new THREE.Color(0xf1bb85), 0.186)
  const boardTint = () => color.clone().multiplyScalar(0.82 + rng() * 0.33)
  house.box(m.stone, 0xb6b5ae, [0, 0.109, 0], [w + 0.067, 0.476, d + 0.078])
  house.box(m.timber, shadow, [0, (0.31 + eave) / 2, 0], [w - 0.069, eave - 0.31, d - 0.069])
  const rows = Math.round((eave - 0.343) / (0.189 + rng() * 0.046))
  const height = (eave - 0.343) / rows
  for (let k = 0; k < 4; k++) {
    const gable = k % 2 === 0, width = gable ? w : d
    const wall = house.side(k, (gable ? d : w) / 2)
    for (let i = 0; i < rows; i++) {
      wall.shape(m.timber, boardTint(), plank, [0, 0.343 + height * (i + 0.5), 0], [width, height, 0.038])
    }
    wall.box(m.timber, oak, [0, 0.367, 0.011], [width + 0.158, 0.136, 0.105])
    wall.box(m.timber, oak, [0, eave - 0.024, 0.031], [width + 0.216, 0.165, 0.126])
    wall.box(m.timber, 0xb6875f, [-width / 2, (eave + 0.32) / 2, 0], [0.19, eave - 0.318, 0.19])
    if (gable) {
      const boards = Math.round(w / 0.204), step = w / boards
      for (let i = 0; i < boards; i++) {
        const x = step * (i + 0.5) - w / 2
        const rise = ridge - eave - h.pitch * Math.abs(x)
        wall.box(m.timber, boardTint(), [x, eave + rise / 2, -0.033], [step - 0.008, rise + 0.035, 0.105])
      }
      wall.shape(m.timber, shadow, surface([-w / 2, eave, 0, w / 2, eave, 0, 0, ridge, 0], [0, 1, 2]))
      if (k === 0) facade(h, wall)
      else if (h.near) {
        windowBay(h, wall, [-1.22, 1.622, 1.122, 1.06], 3, 2, 0.51)
        windowBay(h, wall, [1.224, 1.622, 1.122, 1.06], 3, 2, 0)
      }
    } else {
      const wide = (h.id + k) % 3 === 0
      windowBay(h, wall, [-d * 0.226, 1.591, wide ? 1.82 : 1.202, 1.179], wide ? 4 : 3, 3, 0.76)
      windowBay(h, wall, [d * 0.231, 1.591, 1.243, 1.179], 3, 3, wide ? 0 : 0.59)
    }
  }
}

function clock(m, wall) {
  const cy = 5.793
  const face = new THREE.CircleGeometry(0.805, 48)
  const colors = [1, 1, 1]
  for (let i = 1; i < face.attributes.position.count; i++) colors.push(0.64, 0.56, 0.45)
  face.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  wall.rod(m.iron, iron, [0, cy, 0.05], [0, cy, 0.252], 0.94, 48)
  wall.shape(m.brass, 0xd0a158, new THREE.TorusGeometry(0.852, 0.066, 6, 48), [0, cy, 0.254])
  wall.shape(m.light, [1.811, 0.899, 0.257], face, [0, cy, 0.26])
  const dial = (a, r) => [Math.sin(a) * r, cy + Math.cos(a) * r]
  for (let i = 0; i < 60; i++) {
    const a = i * TAU / 60, major = i % 5 === 0
    wall.box(m.iron, iron, [...dial(a, major ? 0.658 : 0.723), 0.28],
      [major ? 0.051 : 0.015, major ? 0.167 : 0.046, 0.033], -a)
  }
  // 23:45, with a counterweight on the long hand.
  wall.beam(m.iron, iron, dial(TAU * 0.75, -0.137), dial(TAU * 0.75, 0.637), 0.312, 0.055, 0.055)
  wall.beam(m.iron, iron, dial(-TAU / 48, 0), dial(-TAU / 48, 0.48), 0.338, 0.079, 0.054)
  wall.rod(m.brass, 0xe4b469, [0, cy, 0.32], [0, cy, 0.41], 0.083, 10)
  wall.glow([0, cy, 0.394], 0xffbc66, 2.05, 0.13)
}

function spire(h, tower) {
  const { m } = h
  const vertices = [], triangles = []
  const profile = [
    [2.11, 6.981], [2.258, 7.021], [2.284, 7.131], [2.217, 7.248],
    [1.86, 7.452], [1.544, 7.726], [1.206, 8.228], [0.743, 9.118], [0.058, 10.639]
  ]
  for (const [r, y] of profile) {
    for (let i = 0; i <= 12; i++) {
      const t = i / 6 - 1, k = vertices.length / 3
      const wave = Math.sin(t * 3 * Math.PI) * 0.018 + 0.098 * t ** 2
      vertices.push(t * r, y + wave * r / 2.284, r)
      if (i && k > 13) triangles.push(k - 14, k - 13, k, k - 14, k, k - 1)
    }
  }
  const snow = surface(vertices, triangles)
  tower.box(m.timber, oak, [0, 6.974, 0], [4.327, 0.259, 4.327])
  for (let k = 0; k < 4; k++) {
    const face = tower.side(k)
    face.shape(m.snow, 0xf4f9ff, snow)
    face.rod(m.iron, 0x6b5037, [1.735, 6.248, 1.735], [2.094, 6.893, 2.094], 0.088)
    if (k !== 2) lights(h, face, [-2.139, 6.939, 2.182], [2.139, 6.939, 2.182], 0.243, 6)
  }
  tower.rod(m.iron, iron, [0, 10.374, 0], [0, 11.174, 0], 0.204, 8, 0.008)
  tower.shape(m.brass, 0xffdc92, drift, [0, 10.843, 0], [0.141, 0.158, 0.141])
}

function clockTower(scene) {
  const h = { ...scene, rng: random(1225), trim: 0xd1a276, near: false, period: 6 }
  const { m } = h
  const tower = frame(h, -5.45, -13.3, 0.162)
  tower.box(m.stone, 0xbfb3a8, [0, 1.656, 0], [3.527, 3.57, 3.527])
  tower.box(m.stone, 0xb49f87, [0, 0.195, 0], [3.846, 0.635, 3.846])
  tower.box(m.timber, 0x915038, [0, 5.128, 0], [3.445, 3.568, 3.445])
  tower.box(m.timber, oak, [0, 3.417, 0], [3.974, 0.197, 3.974])
  tower.box(m.snow, 0xe3edf7, [0, 3.551, 0], [4.013, 0.12, 4.013])
  tower.box(m.timber, oak, [0, 4.679, 0], [3.721, 0.163, 3.721])
  for (let k = 0; k < 4; k++) {
    const wall = tower.side(k, 1.753)
    for (let i = 0; i < 8; i++) {
      wall.box(m.stone, i % 2 ? 0xb29c88 : 0xcbb9a4,
        [-1.62, 0.652 + 0.349 * i, -0.115], [0.408, 0.329, 0.386])
    }
    for (let i = -9; i <= 9; i++) {
      wall.box(m.timber, i % 2 ? 0x9c604b : 0xb17757, [0.179 * i, 5.838, -0.004], [0.167, 2.113, 0.071])
    }
    wall.box(m.timber, oak, [-1.658, 5.143, -0.088], [0.229, 3.506, 0.25])
    if (k === 2) continue
    for (const sign of sides) {
      windowBay(h, wall, [sign * 0.761, 1.99, 0.578, 1.527], 2, 4, 0.64)
      windowBay(h, wall, [sign * 0.771, 4.117, 1.284, 0.741], 4, 2, 0.853)
      if (k !== 0) windowBay(h, wall, [sign * 0.694, 5.817, 0.891, 1.382], 3, 4, 0.501)
    }
    if (k === 0) clock(m, wall)
  }
  spire(h, tower)
}

export function createCabins(m, glows, sites) {
  const scene = { m, glows, batch: new Batch(), rooms: roomMaterial(m), chimneys: [] }
  const layouts = [0, -1, 1, 0, -1, 1, 0, 1, -1]
  sites.forEach((site, id) => {
    const h = {
      ...scene, ...site, id, rng: random(4821 + id * 271),
      pitch: (site.ridge - site.eave) * 2 / site.w,
      near: id === 0 || id === 1 || id === 5 || id === 6,
      layout: layouts[id % layouts.length], railing: id % 3 !== 2,
      accent: [0x294640, 0x853128, 0x243743, 0x783524][id % 4],
      trim: [0xe0c9a7, 0xd8b68e, 0xb88054, 0xc5bba6][id % 4],
      stack: id % 2 ? 1 : -1, period: [6, 4, 8][id % 3]
    }
    const house = frame(h, site.x, site.z, site.yaw)
    shell(h, house)
    roof(h, house)
  })
  clockTower(scene)
  const group = scene.batch.finish()
  group.name = 'Timber cabins and clock tower'
  group.userData.chimneys = scene.chimneys
  return group
}
