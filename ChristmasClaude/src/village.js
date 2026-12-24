import * as T from 'three'
import { Batch, aim, instances, place } from './build.js'
import { CHURCH, SIGN, ground, houses, lamps, openings, random } from './layout.js'
import { lit } from './glow.js'
import { fbm, planks, stones, windows } from './textures.js'

const { PI } = Math
export function palette() {
  const wood = planks(), stone = stones()
  const std = (o, l) => lit(new T.MeshStandardMaterial(o), l)
  return {
    wood: std({ ...wood, vertexColors: true, roughness: .86, normalScale: new T.Vector2(1.1, 1.1) }, { bounce: 1.15 }),
    trim: std({ vertexColors: true, roughness: .74 }, { bounce: .85 }),
    stone: std({ ...stone, vertexColors: true, roughness: .92 }, { bounce: 1.1 }),
    snow: std({ color: 0xe2eaf6, vertexColors: true, roughness: .84 }, { bounce: .4 }),
    iron: std({ color: 0x15171b, vertexColors: true, roughness: .42, metalness: .75 }, { bounce: .4 }),
    window: new T.MeshBasicMaterial({ map: windows(), color: new T.Color(2.5, 2.1, 1.75) }),
    woodIn: std({ ...wood, vertexColors: true, roughness: .72 }, { indoor: true }),
    trimIn: std({ vertexColors: true, roughness: .62 }, { indoor: true }),
    stoneIn: std({ ...stone, vertexColors: true, roughness: .9 }, { indoor: true }),
  }
}

const bump = fbm(64, 5, 4, 61)
const lump = (x, z) => bump[(Math.floor(Math.abs(z) * 9) & 63) * 64 + (Math.floor(Math.abs(x) * 9 + 31) & 63)]
// 屋顶积雪：沿坡面加厚、边缘收圆、檐口微微垂下，屋脊处自然抹平。
function snowCap(w, d, rise, thick = .34) {
  const S = 28, L = 22, p = [], idx = []
  for (let j = 0; j <= L; j++) for (let i = 0; i <= S; i++) {
    const s = i / S * 2 - 1, t = j / L * 2 - 1
    const a = Math.sqrt(s * s + .006) - .03
    const edge = Math.sqrt(Math.max(0, 1 - Math.abs(s) ** 9)) * Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 14))
    const h = thick * edge * (.78 + .5 * lump(s * w / 2 + 9, t * d / 2 + 9))
    const lip = Math.max(0, Math.abs(s) - .9) * .45
    p.push(s * w / 2 * (1 + .012 * edge), rise * (1 - a) + h * 1.12 - lip, t * d / 2 * (1 + .01 * edge))
  }
  for (let j = 0; j < L; j++) for (let i = 0; i < S; i++) {
    const a = j * (S + 1) + i, b = a + 1, c = a + S + 1
    idx.push(a, c, b, b, c, c + 1)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(p.length / 3 * 2), 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
export function mound(w, h, d) {
  const g = new T.SphereGeometry(1, 14, 8, 0, PI * 2, 0, PI / 2)
  g.scale(w / 2, h, d / 2)
  return g
}
function gable(w, h, rise, depth) {
  const s = new T.Shape([[-w / 2, -.8], [w / 2, -.8], [w / 2, h], [0, h + rise], [-w / 2, h]].map(p => new T.Vector2(...p)))
  return new T.ExtrudeGeometry(s, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2)
}
function windowPlane(w, h, cell) {
  const g = new T.PlaneGeometry(w, h), uv = g.attributes.uv
  for (let i = 0; i < 4; i++) uv.setXY(i, (uv.getX(i) + cell % 2) / 2, (uv.getY(i) + Math.floor(cell / 2)) / 2)
  return g
}
export const sideMatrix = (b, o) => {
  const half = (o.side % 2 ? b.w : b.d) / 2
  const [x, z, r] = [[o.u, half, 0], [half, -o.u, PI / 2], [-o.u, -half, PI], [-half, o.u, -PI / 2]][o.side]
  return place(x, o.y, z, 0, r, 0)
}

export function village(m) {
  const batch = new Batch(), rnd = random(2412), group = new T.Group()
  const bulbs = [], ice = [], smoke = []
  for (const b of [...houses, CHURCH]) {
    const y = ground(b.x, b.z), M = place(b.x, y, b.z, 0, b.rot, 0), at = (...a) => M.clone().multiply(place(...a))
    const church = b === CHURCH, over = church ? .35 : .55
    if (!b.open) batch.add(church ? m.stone : m.wood, gable(b.w, b.h, b.rise, b.d), M, b.tint, 1.6)
    batch.box(m.stone, b.w + .16, .9, b.d + .16, at(0, b.open ? -.42 : -.3, 0), 0x8f8b86, 1.8)
    // 屋面板、封檐板与积雪
    const W = b.w + over * 2, D = b.d + over * 1.5, slope = Math.atan2(b.rise, b.w / 2), rise = Math.tan(slope) * W / 2
    const len = Math.hypot(W / 2, rise), top = b.h + b.rise + .06
    for (const s of [-1, 1]) {
      batch.box(m.wood, len, .11, D, at(s * W / 4, top - rise / 2, 0, 0, 0, -s * slope), 0x3a2a20)
      for (const z of [-1, 1]) batch.box(m.trim, len + .04, .2, .06, at(s * W / 4, top - rise / 2 - .03, z * (D / 2 + .02), 0, 0, -s * slope), church ? 0xb7b0a2 : 0xd9cdb8)
    }
    batch.add(m.snow, snowCap(W + .12, D + .14, rise, church ? .26 : .36), at(0, top - rise - .015, 0))
    // 檐下冰凌与屋檐彩灯
    for (const s of [-1, 1]) {
      for (let k = 0; k < 24; k++) {
        const l = .1 + rnd() ** 3 * .48
        ice.push(at(s * (W / 2 - .01), top - rise - .06 - l / 2, (rnd() - .5) * D * .97, PI, 0, 0, [1, l, 1]))
      }
      if (!church) for (const z of [1]) for (let k = 0; k <= 13; k++) {
        const t = k / 13
        bulbs.push([at(s * W / 2 * (1 - t), top - rise * (1 - t) - .2 - Math.sin(t * PI * 4) ** 2 * .05, z * (D / 2 + .08)), k + (s > 0 ? 2 : 0)])
      }
    }
    for (const o of openings(b)) {
      const S = M.clone().multiply(sideMatrix(b, o)), put = (...a) => S.clone().multiply(place(...a))
      if (o.door) { door(batch, m, b, o, put, church); continue }
      batch.add(m.window, windowPlane(o.w, o.h, Math.floor(rnd() * 4)), put(0, 0, .035))
      const c = church ? 0x8c8578 : 0xe2d6c0, f = .09
      batch.box(m.trim, o.w + f * 2, f, .12, put(0, o.h / 2 + f / 2, .04), c)
      batch.box(m.trim, o.w + f * 3, f, .2, put(0, -o.h / 2 - f / 2, .07), c)
      for (const s of [-1, 1]) batch.box(m.trim, f, o.h, .12, put(s * (o.w + f) / 2, 0, .04), c)
      batch.add(m.snow, mound(o.w + .2, .1, .24), put(0, -o.h / 2, .09))
      if (!church && o.y < b.h) for (const s of [-1, 1]) batch.box(m.wood, .34, o.h + .1, .05, put(s * (o.w / 2 + .29), 0, .04), 0x3d4b3f)
    }
    if (church) steeple(batch, m, b, at, bulbs)
    else {
      const cx = b.w * .24, cz = b.open ? -b.d / 2 + .5 : -b.d * .18, base = b.h + b.rise - .4
      batch.box(m.stone, .78, 2.3, .78, at(b.open ? 0 : cx, base + .55, cz), 0x9a928a, 1.8)
      batch.add(m.snow, mound(.94, .24, .94), at(b.open ? 0 : cx, base + 1.7, cz))
      smoke.push(new T.Vector3(0, 0, 0).applyMatrix4(at(b.open ? 0 : cx, base + 1.95, cz)))
    }
  }
  street(batch, m, rnd)
  group.add(batch.build())
  const icicle = new T.ConeGeometry(.022, 1, 5)
  const iceMesh = instances(icicle, lit(new T.MeshStandardMaterial({ color: 0xbfd8ee, roughness: .12, transparent: true, opacity: .72 }), { bounce: 1 }), ice)
  const colors = [0xffb347, 0xff3b2f, 0x3bff83, 0x4aa8ff, 0xffd27a].map(c => new T.Color(c).multiplyScalar(4.4))
  const bulbMesh = instances(new T.SphereGeometry(.042, 8, 6), new T.MeshBasicMaterial({ toneMapped: false }), bulbs.map(b => b[0]), bulbs.map(b => colors[b[1] % colors.length]))
  group.add(iceMesh, bulbMesh)
  return { group, smoke }
}

function door(batch, m, b, o, put, church) {
  const f = .13, c = church ? 0x8c8578 : 0xe2d6c0
  for (const s of [-1, 1]) batch.box(m.trim, f, o.h + .1, .16, put(s * (o.w + f) / 2, 0, .05), c)
  batch.box(m.trim, o.w + f * 2.6, f * 1.2, .2, put(0, o.h / 2 + f / 2, .06), c)
  batch.add(m.snow, mound(o.w + .42, .13, .32), put(0, o.h / 2 + f, .08))
  batch.box(m.stone, o.w + .7, .22, .8, put(0, -o.h / 2 - .06, .46), 0x8f8b86, 1.8)
  if (b.open || church) return
  batch.box(m.wood, o.w, o.h, .07, put(0, 0, .03), church ? 0x4b2c1c : 0x6d2018)
  const wreath = new T.TorusGeometry(.21, .068, 7, 22)
  batch.add(m.trim, wreath, put(0, .36, .11), 0x1f4a2b)
  batch.add(m.trim, new T.SphereGeometry(.05, 8, 6), put(0, .15, .19), 0xb3231c)
  for (const s of [-1, 1]) batch.add(m.trim, new T.ConeGeometry(.055, .15, 6), put(s * .08, .13, .18, 0, 0, s * 1.9), 0xb3231c)
}

function steeple(batch, m, b, at) {
  const z = b.d / 2 - 1.2, H = 10.6
  batch.box(m.stone, 3, H + .8, 3, at(0, H / 2 - .4, z + .4), 0xaaa498, 1.8)
  for (const y of [5.6, H]) batch.box(m.trim, 3.3, .22, 3.3, at(0, y, z + .4), 0x8c8578)
  batch.add(m.trim, new T.ConeGeometry(2.3, 6.6, 4), at(0, H + 3.4, z + .4, 0, PI / 4, 0), 0x27343c)
  const cap = new T.ConeGeometry(2.36, 5.2, 4, 6, true)
  batch.add(m.snow, cap, at(.0, H + 2.86, z + .4, 0, PI / 4, 0))
  batch.add(m.iron, new T.CylinderGeometry(.03, .03, 1.5, 6), at(0, H + 7.2, z + .4))
  batch.add(m.iron, new T.OctahedronGeometry(.2), at(0, H + 8, z + .4))
  // 正门开在钟楼脚下，门缝里透出烛光。
  const front = z + .4 + 1.52
  batch.add(m.window, windowPlane(1.5, 2.5, 1), at(0, 1.27, front))
  for (const s of [-1, 1]) {
    batch.box(m.wood, .5, 2.5, .08, at(s * .5, 1.27, front + .03), 0x4b2c1c)
    batch.box(m.trim, .16, 2.7, .2, at(s * .84, 1.32, front + .03), 0x8c8578)
  }
  batch.box(m.trim, 2, .2, .26, at(0, 2.68, front + .04), 0x8c8578)
  batch.add(m.snow, mound(2.1, .2, .5), at(0, 2.77, front + .08))
  for (const [x, dz, r] of [[0, 1.52, 0], [1.52, 0, PI / 2], [-1.52, 0, -PI / 2]]) {
    batch.add(m.window, windowPlane(1.05, 1.9, 1), at(x, 8.3, z + .4 + dz, 0, r, 0))
    batch.box(m.trim, 1.3, .14, .16, at(x, 7.28, z + .4 + dz, 0, r, 0), 0x8c8578)
  }
}

function street(batch, m, rnd) {
  for (const l of lamps) {
    const y = ground(l.x, l.z), at = (...a) => place(l.x, y, l.z).multiply(place(...a))
    batch.add(m.iron, new T.CylinderGeometry(.04, .055, 2.9, 8), at(0, 1.4, 0))
    batch.add(m.iron, new T.CylinderGeometry(.09, .15, .42, 10), at(0, .15, 0))
    batch.add(m.iron, new T.ConeGeometry(.27, .22, 6), at(0, 3.4, 0))
    batch.add(m.iron, new T.CylinderGeometry(.13, .09, .06, 6), at(0, 2.86, 0))
    for (let k = 0; k < 6; k++) batch.box(m.iron, .016, .42, .016, at(Math.cos(k * PI / 3) * .155, 3.09, Math.sin(k * PI / 3) * .155, 0, 0, 0))
    batch.add(m.snow, mound(.56, .17, .56), at(0, 3.43, 0))
    batch.add(m.snow, mound(.75, .2, .75), at(.08, -.02, .04))
  }
  // 街边矮栅栏：每根桩顶一小撮雪，横杆压一条雪线。
  for (const x of [-4.55, 4.55]) for (let z = 9.4; z < 31; z += 1.45) {
    if ((x < 0 && z > 15.4 && z < 19.6) || (x > 0 && z > 16.8 && z < 20.8)) continue
    const j = (rnd() - .5) * .1, y = ground(x, z), z1 = z + 1.45, y1 = ground(x, z1)
    batch.box(m.wood, .1, 1.05, .1, place(x, y + .4, z, j, 0, j), 0x7d6550)
    batch.add(m.snow, mound(.19, .12, .19), place(x + j * .4, y + .92, z))
    for (const h of [.4, .74]) {
      batch.add(m.wood, new T.BoxGeometry(.05, 1, .09), aim([x, y + h, z], [x, y1 + h, z1]), 0x7d6550, 1.6)
      batch.add(m.snow, new T.CylinderGeometry(.044, .044, 1, 6), aim([x, y + h + .055, z], [x, y1 + h + .055, z1]))
    }
  }
}

// 灯牌框架，发光文字由 sign.js 单独画，换祝福语时只更新一张贴图。
export function signFrame(m) {
  const batch = new Batch(), y = ground(SIGN.x, SIGN.z), { w, h } = SIGN
  const at = (...a) => place(SIGN.x, y, SIGN.z).multiply(place(...a))
  for (const s of [-1, 1]) {
    batch.box(m.wood, .17, SIGN.y + h / 2 + .5, .17, at(s * (w / 2 + .05), (SIGN.y + h / 2) / 2, 0), 0x6b4a33)
    batch.add(m.snow, mound(.34, .17, .34), at(s * (w / 2 + .05), SIGN.y + h / 2 + .24, 0))
    batch.add(m.snow, mound(.8, .22, .7), at(s * (w / 2 + .05), -.03, .05))
  }
  batch.box(m.wood, w, h, .09, at(0, SIGN.y, -.02), 0xa9764c)
  for (const s of [-1, 1]) batch.box(m.wood, w + .1, .13, .16, at(0, SIGN.y + s * (h / 2 + .03), 0), 0x7a553a)
  const cap = new T.CapsuleGeometry(.12, w - .15, 6, 40).rotateZ(PI / 2), p = cap.attributes.position
  for (let i = 0; i < p.count; i++) p.setY(i, Math.max(-.02, p.getY(i)) * (.8 + .7 * lump(p.getX(i) * 1.6 + 5, 1)))
  cap.computeVertexNormals()
  batch.add(m.snow, cap, at(0, SIGN.y + h / 2 + .09, 0))
  return batch.build()
}
