// 空间契约：1 单位 = 1 米，+Y 向上，圣诞树在原点，玩家从 +Z 沿雪街走向 -Z。
// 建模、碰撞、烘光、脚步共用这一份数据，改布局只改这里。
const { sin, cos, exp, hypot, min, max, abs } = Math
const clamp = (v, a, b) => min(b, max(a, v))
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

export const EYE = 1.6
export const LIMIT = 41
export const TREE = { x: 0, z: 0, r: 3.1, h: 11.5 }
export const SIGN = { x: 0, z: 5.1, w: 3.7, h: 1.58, y: 1.36 }
export const DOUDOU = { x: 3.35, z: 5.9, yaw: -.22, scale: 1.45 }

// rot 是房子正面（局部 +Z）绕 Y 轴的朝向；h 为墙高，rise 为屋脊抬升。
export const houses = [
  { id: 'cabin', x: -12.6, z: 1.2, w: 6.4, d: 7.4, h: 2.75, rise: 2.5, rot: Math.PI / 2, tint: 0x6b4028, open: true },
  { id: 'red', x: -9.6, z: 17.6, w: 5.6, d: 7, h: 3.7, rise: 3, rot: Math.PI / 2 - .12, tint: 0x7d2a20 },
  { id: 'ochre', x: 9.7, z: 18.8, w: 6, d: 7.2, h: 3.9, rise: 3.1, rot: -Math.PI / 2 + .1, tint: 0xa06a2c },
  { id: 'blue', x: 13.2, z: 5.2, w: 5.8, d: 6.8, h: 3.6, rise: 2.9, rot: -Math.PI / 2 - .08, tint: 0x35506a },
  { id: 'cream', x: 11.8, z: -10.2, w: 6.2, d: 6.6, h: 3.8, rise: 3.1, rot: -Math.PI / 2 + .62, tint: 0xa9967a },
  { id: 'brown', x: -11.4, z: -11.8, w: 6, d: 6.8, h: 3.6, rise: 3, rot: Math.PI / 2 - .6, tint: 0x5a3a2a },
  { id: 'green', x: -10.2, z: 31.5, w: 6, d: 7, h: 3.7, rise: 3, rot: Math.PI / 2 + .15, tint: 0x3f5a48 },
  { id: 'rose', x: 10.4, z: 32.5, w: 6, d: 7, h: 3.7, rise: 3, rot: -Math.PI / 2 - .15, tint: 0x8a4438 },
]
export const CHURCH = { id: 'church', x: 0, z: -33, w: 7, d: 11, h: 5, rise: 4.6, rot: 0, tint: 0xb9b3a6 }
export const cabin = houses[0]

export const lamps = [
  [-3.5, 24.5], [3.5, 19.5], [-3.5, 13.8], [3.7, 11.2], [-7.1, -4.6], [7.2, -3.4], [2.6, -15.5], [-2.6, -21.5],
].map(([x, z]) => ({ x, z, y: 3.05 }))

const wave = (x, z) => .11 * sin(x * .31 + 1.3) * cos(z * .27) + .06 * sin(x * .71 - z * .53) + .025 * sin(x * 1.7 + z * 1.3)

export function ground(x, z) {
  const r = hypot(x, z)
  // 街道和广场被踩实，比两侧新雪低一截。
  const street = (1 - smooth(1.9, 3.6, abs(x))) * smooth(-27, -24, z)
  const plaza = 1 - smooth(8.2, 11.4, r)
  const packed = max(street, plaza)
  const hill = 2.6 * exp(-((x / 15) ** 2) - ((z + 35) / 11) ** 2)
  const rim = 9.5 * smooth(36, 84, hypot(x, z - 2)) + 3.2 * smooth(27, 50, abs(x))
  const banks = .34 * smooth(2.2, 4.4, abs(x)) * (1 - plaza)
  return (wave(x, z) + banks) * (1 - packed * .86) + hill + rim - packed * .05
}

export function toWorld(b, lx, lz) {
  const c = cos(b.rot), s = sin(b.rot)
  return [b.x + lx * c + lz * s, b.z - lx * s + lz * c]
}
export function toLocal(b, x, z) {
  const c = cos(b.rot), s = sin(b.rot), dx = x - b.x, dz = z - b.z
  return [dx * c - dz * s, dx * s + dz * c]
}

// 局部坐标：side 0 正面 +Z、1 右 +X、2 背面、3 左。模型和烘光都读这一张表。
export function openings(b) {
  const list = []
  const add = (side, u, y, w, h, door = false) => list.push({ side, u, y, w, h, door })
  if (b.id === 'church') {
    for (const side of [1, 3]) for (const u of [-3.4, 0, 3.4]) add(side, u, 2.7, .95, 2.3)
    add(0, 0, 1.3, 1.7, 2.6, true)
    return list
  }
  if (b.open) {
    add(0, 0, 1.12, 1.25, 2.24, true)
    add(0, -2.05, 1.5, 1.05, 1.1); add(0, 2.05, 1.5, 1.05, 1.1)
    add(1, .6, 1.5, 1.2, 1.1); add(3, .6, 1.5, 1.2, 1.1)
    return list
  }
  add(0, 0, 1.08, 1.05, 2.16, true)
  add(0, -b.w * .31, 1.55, .95, 1.15); add(0, b.w * .31, 1.55, .95, 1.15)
  add(0, 0, b.h + b.rise * .3, .85, .95)
  for (const side of [1, 3]) for (const u of [-b.d * .26, b.d * .26]) add(side, u, 1.6, .95, 1.15)
  return list
}
export function openingWorld(b, o) {
  const half = o.side % 2 ? b.w / 2 : b.d / 2
  const [lx, lz, nx, nz] = [[o.u, half, 0, 1], [half, -o.u, 1, 0], [-o.u, -half, 0, -1], [-half, o.u, -1, 0]][o.side]
  const [x, z] = toWorld(b, lx, lz)
  const [ax, az] = toWorld(b, lx + nx, lz + nz)
  return { x, z, y: ground(b.x, b.z) + o.y, nx: ax - x, nz: az - z, w: o.w, h: o.h, door: o.door }
}

// 固定种子，保证每次打开、每次复拍都是同一片林子。
export function random(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6D2B79F5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export const firs = (() => {
  const rnd = random(1224), list = []
  for (let i = 0; i < 5200 && list.length < 210; i++) {
    const a = rnd() * Math.PI * 2, r = 15 + 62 * Math.sqrt(rnd())
    const x = cos(a) * r, z = sin(a) * r + 2
    if (abs(x) < 5.6 && z > -30) continue
    if (abs(x) < 7.5 && z < -20 && z > -46) continue
    if ([...houses, CHURCH].some(b => hypot(b.x - x, b.z - z) < 7)) continue
    if (list.some(t => hypot(t.x - x, t.z - z) < 2.5)) continue
    const far = hypot(x, z) > 38
    list.push({ x, z, s: (far ? 1.15 : .8) + rnd() * .75, yaw: rnd() * 6.28, kind: Math.floor(rnd() * 3) })
  }
  return list
})()

const circles = [
  [TREE.x, TREE.z, TREE.r - .15], [DOUDOU.x, DOUDOU.z, .62],
  ...lamps.map(l => [l.x, l.z, .24]),
  ...firs.filter(t => hypot(t.x, t.z) < LIMIT + 3).map(t => [t.x, t.z, .55 * t.s]),
]
const WALL = .3
export function canStand(x, z) {
  if (hypot(x, z) > LIMIT) return false
  if (abs(x - SIGN.x) < SIGN.w / 2 + .35 && abs(z - SIGN.z) < .42) return false
  for (const [cx, cz, r] of circles) if (hypot(x - cx, z - cz) < r + .16) return false
  for (const b of [...houses, CHURCH]) {
    const [lx, lz] = toLocal(b, x, z)
    const ox = b.w / 2 + WALL, oz = b.d / 2 + WALL
    if (abs(lx) > ox || abs(lz) > oz) continue
    if (!b.open) return false
    // 小木屋能进：正面门洞留 1.25 米，里面避开壁炉和扶手椅。
    const inside = abs(lx) < b.w / 2 - .42 && lz < b.d / 2 - .4 && lz > -b.d / 2 + 1.45
    const door = abs(lx) < .42 && lz > b.d / 2 - .8
    if (!inside && !door) return false
    if (hypot(lx - 1.62, lz + 1.05) < .72 || hypot(lx + 2.3, lz - 2.3) < .75) return false
  }
  return true
}
export function indoors(x, z) {
  const [lx, lz] = toLocal(cabin, x, z)
  return abs(lx) < cabin.w / 2 && abs(lz) < cabin.d / 2
}
// 室内踩木地板，比外面的雪高 12 厘米。
export function floor(x, z) {
  const [lx, lz] = toLocal(cabin, x, z)
  const inside = (1 - smooth(cabin.w / 2, cabin.w / 2 + .1, abs(lx))) * (1 - smooth(cabin.d / 2 - .05, cabin.d / 2 + .55, abs(lz)))
  return ground(x, z) * (1 - inside) + (ground(cabin.x, cabin.z) + .12) * inside
}

const [hearthX, hearthZ] = toWorld(cabin, 0, .7)
export const viewpoints = [
  { name: '雪街', x: 0, z: 26.5, yaw: 0, pitch: .075 },
  { name: '圣诞树', x: -.7, z: 12.2, yaw: -.06, pitch: .17 },
  { name: '豆豆', x: 3.7, z: 9.3, yaw: .1, pitch: -.12 },
  { name: '壁炉', x: hearthX, z: hearthZ, yaw: Math.PI / 2, pitch: -.03 },
]
