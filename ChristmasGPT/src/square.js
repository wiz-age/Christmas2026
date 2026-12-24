import * as THREE from 'three'
import { Batch, random } from './batch.js'
import { fences, ground, lamps, snowman, postbox } from './plan.js'

const red = 0xc31924, dark = 0x253244, gold = 0xf2b75a, white = 0xffffff
const bulb = [5.7, 2.12, 0.41]

function lamp(b, m, glows, x, z) {
  const y = ground(x, z), point = h => [x, y + h, z]
  const pipe = (start, end, r, top = r, mat = m.iron, color = dark) =>
    b.rod(mat, color, point(start), point(end), r, 12, top)
  pipe(-0.14, 0.21, 0.21, 0.19)
  pipe(0.2, 0.6, 0.145, 0.1)
  pipe(0.57, 2.51, 0.076, 0.057)
  for (const [h, r] of [[0.25, 0.156], [0.59, 0.123], [0.66, 0.084], [2.19, 0.093], [2.39, 0.11]]) {
    pipe(h, h + 0.043, r, r, m.brass, gold)
    pipe(h - 0.044, h, r * 0.9, r)
  }
  pipe(2.45, 2.6, 0.1, 0.248)
  pipe(2.59, 2.645, 0.252)
  b.rod(m.light, [3.75, 1.32, 0.25], point(2.64), point(3.16), 0.173, 6, 0.239)
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * i / 3
    const p = (h, r) => [x + Math.sin(a) * r, y + h, z + Math.cos(a) * r]
    b.rod(m.iron, dark, p(2.62, 0.185), p(3.2, 0.256), 0.024, 6)
  }
  pipe(3.15, 3.22, 0.327, 0.335)
  pipe(3.22, 3.44, 0.34, 0.075)
  pipe(3.26, 3.475, 0.345, 0.085, m.snow, white)
  pipe(3.4, 3.57, 0.04, 0.035)
  b.ball(m.brass, gold, point(3.54), [0.072, 0.087, 0.072])
  b.ball(m.snow, white, point(3.604), [0.068, 0.04, 0.071])
  glows.push([...point(2.91), 0xffa13b, 2.9, 0.9], [...point(2.91), 0xffb554, 1.12, 1.4])
  // Wreath, bow and two small brass sleigh bells below the lantern.
  const front = z > 11 ? -1 : 1
  const wz = z + front * 0.118
  for (let i = 0; i < 22; i++) {
    const a = i / 11 * Math.PI
    const p = [x + Math.sin(a) * .276, y + 1.923 + Math.cos(a) * .276, wz]
    b.ball(m.paint, i % 3 ? 0x1d4d36 : 0x236345, p, [.109, .074, .092], 6, 4, [0, 0, -a + .5])
    if (i % 3 === 2) b.ball(m.paint, red, [p[0], p[1], wz + .08 * front], [.039, .039, .039])
  }
  for (const k of [-1, 1]) {
    b.ball(m.paint, red, [x + .112*k, y + 2.195, wz + .09 * front], [.123, .079, .058], 9, 6, [0, 0, k*.35])
    b.box(m.paint, red, [x + .105*k, y + 2.05, wz + .09*front], [.083, .3, .024], [0,0, k*.51])
    b.rod(m.brass, gold, [x + .08*k, y + 2.12, wz + .06*front], [x + .08*k, y + 1.96, wz + .06*front], .033, 8, .079)
  }
  b.ball(m.paint, 0xe02221, [x, y + 2.18, wz + .16*front], [.065,.063,.043])
}

function rail(b, m, glows, [x1, z1, x2, z2]) {
  const n = Math.ceil(Math.hypot(x2-x1, z2-z1) / 1.78)
  const point = (u, h) => {
    const x = x1 + (x2-x1)*u, z = z1 + (z2-z1)*u
    return [x, ground(x, z) + h, z]
  }
  for (let i = 0; i <= n; i++) {
    b.box(m.timber, 0x93604d, point(i/n, .39), [.178, 1.04, .178])
    b.box(m.timber, 0xb68056, point(i/n, .857), [.207, .067, .207])
    b.ball(m.snow, white, point(i/n, .94), [.186, .13, .19])
    if (i === 0) continue
    for (const y of [.32, .69, .765]) {
      const start = new THREE.Vector3(...point((i-1)/n, y)), end = new THREE.Vector3(...point(i/n, y))
      const line = end.clone().sub(start)
      const rot = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1), line.clone().normalize())
      b.box(y === .765 ? m.snow : m.timber, y === .765 ? white : 0x9f6741, start.lerp(end, .5).toArray(),
        y === .765 ? [.156,.087,line.length()] : [.13,.136,line.length()], rot)
    }
    let last
    for (let j = 0; j <= 14; j++) {
      const t = j / 14, p = point((i - 1 + t)/n, .85 - .39 * 4*t*(1-t))
      p[0] -= Math.sign(x1)*.139
      if (last) b.rod(m.paint, 0x18432e, last, p, .04, 5)
      b.ball(m.paint, j % 3 ? 0x24573a : 0x386d4f, p, [.073, .078, .081], 5, 4)
      if (j % 2 === 1) {
        const orb = [p[0] - Math.sign(x1)*.064,p[1]-.043,p[2]+.025]
        b.ball(m.light, j % 4 === 1 ? bulb : [4,1.24,.18], orb, [.033,.035,.033], 6, 4)
        glows.push([...orb, 0xff983c, .4, .88])
      }
      last = p
    }
  }
}

function friend(b, m) {
  const [x,z] = snowman, y = ground(x, z), a = -0.44
  const p = (dx,dy,dz) => [x + dx*Math.cos(a) + dz*Math.sin(a), y+dy, z - dx*Math.sin(a) + dz*Math.cos(a)]
  const berry = 0xc52830, coal = 0x1c2026
  b.ball(m.snow, white, p(0,.36,0), [.532,.523,.52], 28, 18)
  b.ball(m.snow, white, p(.004,.88,0), [.408,.4,.39], 22, 16)
  b.ball(m.snow, white, p(-.01,1.401,.013), [.317,.307,.314], 22, 15)
  for (const sign of [-1,1]) {
    b.ball(m.paint, coal, p(sign*.121,1.451,.302), [.038,.041,.033])
    b.ball(m.paint, white, p(sign*.121-.012,1.466,.33), [.009,.009,.009])
    const hand = p(sign*.702, sign > 0 ? 1.31 : .98, .05)
    b.rod(m.timber, 0x734527, p(sign*.235,.868,0), hand, .033, 7, .015)
    for (let i = 0; i < 3; i++) {
      const tip = [hand[0] + sign*(.05+.068*i), hand[1]+.16-.087*i, hand[2]+.08*sign]
      b.rod(m.timber, 0x834222, hand, tip, .017, 6, .009)
    }
  }
  for (let i = -2; i <= 2; i++) {
    b.ball(m.paint, coal, p(i*.052, 1.28+i*i*.012, .294), [.018,.018,.018])
  }
  for (const [h,d] of [[.567,.482],[.802,.389],[.99,.38]]) {
    b.ball(m.paint, coal, p(.004, h, d), [.041,.043,.015], 9, 6, [0,a,0])
  }
  b.rod(m.paint, 0xff7319, p(0,1.39,.29), p(-.039,1.368,.59), .062, 12, .009)
  b.ball(m.paint, berry, p(0,1.17,.02), [.363,.095,.35], 24, 10, [.05,0,.08])
  for (const [off, length] of [[.166,.435],[.253,.31]]) {
    b.box(m.paint, berry, p(off,1.135-length/2,.334), [.105,length,.053], [.13,a,.21])
    for (let i = 0; i < 2; i++) {
      b.box(m.paint, 0xffd590, p(off+.033,1.17-length+i*.036,.378), [.104,.019,.025], [.13,a,.21])
    }
  }
  b.rod(m.paint, berry, p(-.02,1.61,0), p(.088,1.925,0), .28, 22, .069)
  b.rod(m.paint, 0xf4eee3, p(-.01,1.571,0), p(.004,1.682,0), .29, 26, .27)
  b.ball(m.snow, white, p(.1,1.93,0), [.099,.103,.098], 14, 9)
}

function mailbox(b, m) {
  const [x, z] = postbox, y = ground(x, z)
  const yaw = 0.38
  const p = (dx, dy, dz) => [x + dx*Math.cos(yaw) + dz*Math.sin(yaw), y+dy, z - dx*Math.sin(yaw) + dz*Math.cos(yaw)]
  const block = (mat, color, pos, size) => b.box(mat, color, p(...pos), size, [0,yaw,0])
  b.rod(m.iron, dark, p(0,-.1,0), p(0,.9,0), .106, 10, .067)
  b.rod(m.iron, dark, p(0,-.04,0), p(0,.21,0), .185, 10, .134)
  block(m.paint, red, [0,1.09,0], [.58,.715,.41])
  block(m.paint, 0x8b1b22, [0,.751,0], [.62,.082,.458])
  block(m.brass, gold, [0,.803,0], [.6,.018,.448])
  b.ball(m.paint, red, p(0,1.43,0), [.335,.169,.255], 24, 10, [0,yaw,0])
  b.ball(m.snow, white, p(0,1.49,0), [.355,.144,.27], 24, 10, [0,yaw,.035])
  block(m.brass, gold, [0,1.287,.21], [.455,.122,.036])
  block(m.paint, dark, [0,1.287,.235], [.4,.069,.017])
  block(m.brass, gold, [0,1.046,.208], [.243,.152,.011])
  for (const d of [-1,1]) {
    b.rod(m.paint, 0x8e2a21, p(0,1.029,.22), p(d*.117,1.117,.22), .007, 5)
    b.rod(m.paint, 0x8e2a21, p(d*.117,.971,.22), p(d*.041,1.048,.22), .006, 5)
  }
}

export function square(m, glows) {
  const b = new Batch()
  const rng = random(36)
  for (const [x,z] of lamps) lamp(b, m, glows, x, z)
  for (const line of fences) rail(b, m, glows, line)
  friend(b, m)
  mailbox(b, m)
  for (const k of [-1,1]) {
    for (let i = 0; i < 62; i++) {
      const z = rng()*12.6 + 4.9
      if (z > 10 && z < 12.6) continue
      const x = (3.25 + .65*rng()) * k
      b.ball(m.snow, white, [x, ground(x,z) - .092, z],
        [.34 + .31*rng(), .21+.18*rng(), .4+.45*rng()], 9, 5)
    }
  }
  return b.finish()
}
