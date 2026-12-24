import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { Batch, instances, place } from './build.js'
import { cabin, ground, openings, random } from './layout.js'
import { glow } from './glow.js'
import { sideMatrix } from './village.js'

const { PI } = Math

// 能走进去的小木屋。坐标用房子的局部系：正门在 +Z，壁炉在 -Z 墙正中。
export function hearth(m, noiseMap, card) {
  const { w, d, h, rise } = cabin, root = new T.Group(), rnd = random(88)
  root.position.set(cabin.x, ground(cabin.x, cabin.z), cabin.z)
  root.rotation.y = cabin.rot
  const batch = new Batch(), back = -d / 2, t = .16
  const doors = openings(cabin), door = doors.find(o => o.door)

  // 外墙开门洞，内墙是单独一层，室内外材质各自受光。
  for (const [z, inner] of [[d / 2 - t, false], [d / 2 - t - .02, true], [back, false], [back + t + .02, true]]) {
    const s = new T.Shape([[-w / 2, -.7], [w / 2, -.7], [w / 2, h], [0, h + rise], [-w / 2, h]].map(p => new T.Vector2(...p)))
    if (z > 0) s.holes.push(new T.Path([[-door.w / 2, -.02], [-door.w / 2, door.h], [door.w / 2, door.h], [door.w / 2, -.02]].map(p => new T.Vector2(...p))))
    const g = new T.ExtrudeGeometry(s, { depth: inner ? .02 : t, bevelEnabled: false })
    batch.add(inner ? m.woodIn : m.wood, g, place(0, 0, inner && z > 0 ? z - .02 : z), inner ? 0xc79a6c : cabin.tint, 1.6)
  }
  for (const s of [-1, 1]) {
    batch.box(m.wood, t, h + .7, d, place(s * (w / 2 - t / 2), h / 2 - .35, 0), cabin.tint)
    batch.box(m.woodIn, .02, h, d - t * 2, place(s * (w / 2 - t - .02), h / 2, 0), 0xc79a6c)
    const slope = Math.atan2(rise, w / 2), len = Math.hypot(w / 2, rise)
    batch.box(m.woodIn, len, .04, d - .1, place(s * w / 4, h + rise / 2 - .06, 0, 0, 0, -s * slope), 0x8a5c3a)
  }
  for (const z of [-2, 0, 2]) batch.box(m.woodIn, w - .3, .2, .18, place(0, h - .02, z), 0x6b452b)
  batch.box(m.woodIn, w - .2, .1, d - .2, place(0, .07, 0), 0x80553a, 1.3)
  for (const s of [-1, 1]) batch.box(m.trimIn, .1, door.h, .22, place(s * (door.w / 2 + .02), door.h / 2, d / 2 - t), 0xe2d6c0)

  // 从屋里往外看的窗：深蓝夜色，外窗的暖光片只朝外。
  const night = new T.MeshBasicMaterial({ color: new T.Color(.003, .007, .02) })
  for (const o of doors.filter(o => !o.door)) {
    const S = sideMatrix(cabin, o), put = (...a) => S.clone().multiply(place(...a))
    batch.add(night, new T.PlaneGeometry(o.w, o.h), put(0, 0, -t - .05, 0, PI, 0))
    for (const [x, y, a, b] of [[0, o.h / 2, o.w + .16, .08], [0, -o.h / 2, o.w + .16, .08], [-o.w / 2, 0, .08, o.h], [o.w / 2, 0, .08, o.h], [0, 0, .035, o.h], [0, .1, o.w, .035]]) {
      batch.box(m.trimIn, a, b, .06, put(x, y, -t - .07), 0xe8dcc6)
    }
  }

  // 石砌壁炉
  const fz = back + t + .02
  for (const s of [-1, 1]) batch.box(m.stoneIn, .62, 1.3, .66, place(s * .84, .77, fz + .33), 0xe0d4c4, 1.5)
  batch.box(m.stoneIn, 2.3, .42, .66, place(0, 1.3, fz + .33), 0xe0d4c4, 1.5)
  batch.box(m.stoneIn, 1.9, 3.1, .4, place(0, 3.02, fz + .2), 0xcfc3b3, 1.5)
  batch.box(m.stoneIn, 1.1, 1, .05, place(0, .6, fz + .03), 0x3a322b, 1.5)
  batch.box(m.stoneIn, 2.6, .1, 1.25, place(0, .15, fz + .63), 0xbdb0a0, 1.5)
  batch.add(m.woodIn, new RoundedBoxGeometry(2.62, .13, .86, 2, .03), place(0, 1.57, fz + .42), 0x7a4c2c, 1.4)
  for (const [x, y, r, k] of [[-.12, .3, .2, .09], [.14, .3, -.15, .085], [.02, .43, .75, .075]]) {
    batch.add(m.woodIn, new T.CylinderGeometry(k, k, .72, 9), place(x, y, fz + .34, 0, r, PI / 2), 0x4a3020, 1.2)
  }
  // 壁炉台：针叶花环、蜡烛、袜子
  const sprigs = [], beads = []
  for (let i = 0; i < 230; i++) {
    const u = i / 229 * 2 - 1, sag = -.1 * Math.cos(u * PI * 3) - .02
    sprigs.push(place(u * 1.3 + (rnd() - .5) * .05, 1.56 + sag + (rnd() - .5) * .07, fz + .87 + (rnd() - .5) * .05, rnd() * 6, rnd() * 6, rnd() * 6))
    if (i % 9 === 4) beads.push(place(u * 1.3, 1.54 + sag, fz + .93))
  }
  const green = m.trimIn.clone()
  green.onBeforeCompile = m.trimIn.onBeforeCompile
  green.customProgramCacheKey = m.trimIn.customProgramCacheKey
  green.vertexColors = false
  green.color.set(0x23492c)
  root.add(instances(new T.ConeGeometry(.018, .15, 4), green, sprigs))
  root.add(instances(new T.SphereGeometry(.022, 8, 6), new T.MeshBasicMaterial({ color: new T.Color(3.4, 1.8, .55), toneMapped: false }), beads))
  const sock = new T.Shape()
  sock.moveTo(-.09, 0); sock.lineTo(.09, 0); sock.lineTo(.09, -.24); sock.quadraticCurveTo(.25, -.27, .24, -.36)
  sock.quadraticCurveTo(.2, -.44, .02, -.41); sock.quadraticCurveTo(-.1, -.39, -.09, -.22); sock.closePath()
  ;[[-1.06, 0xa82a22], [.66, 0x2d5b3b], [1.02, 0xa82a22]].forEach(([x, c]) => {
    batch.add(m.trimIn, new T.ExtrudeGeometry(sock, { depth: .05, bevelSize: .015, bevelThickness: .02, bevelSegments: 2 }), place(x, 1.4, fz + .7, 0, 0, .04), c)
    batch.add(m.trimIn, new RoundedBoxGeometry(.23, .1, .1, 2, .03), place(x, 1.4, fz + .725), 0xf1e8da)
  })
  const flames = []
  for (const [x, l] of [[-1.12, .2], [-.98, .13], [1.06, .17]]) {
    batch.add(m.trimIn, new T.CylinderGeometry(.034, .036, l, 10), place(x, 1.64 + l / 2, fz + .5), 0xf5e7c8)
    flames.push(place(x, 1.67 + l, fz + .5, 0, 0, 0, [1, 2.1, 1]))
  }
  root.add(instances(new T.SphereGeometry(.013, 8, 6), new T.MeshBasicMaterial({ color: new T.Color(6, 3.2, 1), toneMapped: false }), flames))

  // 贺卡相框挂在炉台正上方
  batch.add(m.woodIn, new RoundedBoxGeometry(1.66, 1.16, .05, 2, .02), place(0, 2.3, fz + .43), 0x5b361f, 1.4)
  card.mesh.position.set(0, 2.3, fz + .47)
  root.add(card.mesh)

  // 扶手椅、地毯、墙角的礼物堆
  const chair = (...a) => place(1.62, .12, -1.05, 0, -2.15, 0).multiply(place(...a)), red = 0x8c2f26
  batch.add(m.trimIn, new RoundedBoxGeometry(.86, .3, .82, 4, .1), chair(0, .34, 0), red)
  batch.add(m.trimIn, new RoundedBoxGeometry(.86, .85, .22, 4, .1), chair(0, .74, -.36, -.16), red)
  for (const s of [-1, 1]) batch.add(m.trimIn, new RoundedBoxGeometry(.2, .52, .84, 4, .09), chair(s * .44, .42, .02), 0x7c281f)
  batch.add(m.trimIn, new RoundedBoxGeometry(.4, .34, .14, 4, .06), chair(.05, .64, -.18, -.3), 0xe9dcc2)
  batch.add(m.trimIn, new T.CylinderGeometry(1.3, 1.3, .022, 48), place(0, .13, -1.1, 0, 0, 0, [1.15, 1, .8]), 0x7a2a22)
  batch.add(m.trimIn, new T.CylinderGeometry(1.08, 1.08, .026, 48), place(0, .132, -1.1, 0, 0, 0, [1.15, 1, .8]), 0xd9c7a4)
  batch.add(m.trimIn, new T.CylinderGeometry(.94, .94, .03, 48), place(0, .134, -1.1, 0, 0, 0, [1.15, 1, .8]), 0x7a2a22)
  gifts(batch, m.trimIn, [[-2.35, .12, 2.35, .62, .2], [-2.6, .12, 1.72, .42, -.3], [-2.3, .74, 2.38, .36, .6]])
  root.add(batch.build({ cast: true }))

  // 火焰：一张朝向房间的面片，噪声向上滚动
  const fire = new T.ShaderMaterial({
    transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false,
    uniforms: { time: { value: 0 }, noiseMap: { value: noiseMap } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      uniform float time;
      uniform sampler2D noiseMap;
      void main() {
        vec2 p = vec2(vUv.x * 2. - 1., vUv.y);
        float a = texture2D(noiseMap, vec2(p.x * .13 + .1, p.y * .12 - time * .19)).r;
        float b = texture2D(noiseMap, vec2(p.x * .29 + .6, p.y * .21 - time * .33)).g;
        float shape = 1. - abs(p.x + (a - .5) * p.y * 1.5) * (1.12 + p.y * 1.4);
        float f = shape * 1.45 + (b - .5) * 1.7 - p.y * 1.32;
        f = smoothstep(.02, .85, f) * smoothstep(0., .06, p.y);
        vec3 col = mix(vec3(1.4, .16, .01), vec3(5.4, 2.1, .36), smoothstep(.1, .62, f));
        col = mix(col, vec3(9., 5.4, 1.9), smoothstep(.6, 1., f));
        gl_FragColor = vec4(col * f, 1.);
      }`,
  })
  for (const [z, s] of [[.3, 1], [.42, .78]]) {
    const plane = new T.Mesh(new T.PlaneGeometry(.92 * s, .82 * s), fire)
    plane.position.set(s < 1 ? .05 : -.03, .26 + .41 * s, fz + z)
    root.add(plane)
  }
  const light = new T.PointLight(0xffa35c, 7, 7.5, 1.5)
  light.position.set(0, .72, fz + .95)
  root.add(light)
  const at = new T.Vector3(0, .8, fz + .5).applyEuler(root.rotation).add(root.position)
  function update(time) {
    const f = .82 + .1 * Math.sin(time * 9.1) + .07 * Math.sin(time * 17.3 + 1.2) + .06 * Math.sin(time * 5.3 + 2)
    fire.uniforms.time.value = time
    glow.glowFire.value = f
    light.intensity = 7 * f
    card.update(f)
  }
  return { root, update, at, light }
}

export function gifts(batch, material, list) {
  const skins = [[0xa8261f, 0xe8c36a], [0x1f5a3a, 0xf0e6d2], [0xe9dfcc, 0xa8261f], [0x274a74, 0xe8c36a]]
  list.forEach(([x, y, z, s, r], i) => {
    const [a, b] = skins[i % skins.length], at = (...p) => place(x, y, z, 0, r, 0).multiply(place(...p)), h = s * .8
    batch.add(material, new RoundedBoxGeometry(s, h, s, 2, .015), at(0, h / 2, 0), a)
    batch.add(material, new T.BoxGeometry(s * .16, h * 1.015, s * 1.02), at(0, h / 2, 0), b)
    batch.add(material, new T.BoxGeometry(s * 1.02, h * 1.015, s * .16), at(0, h / 2, 0), b)
    for (const k of [-1, 1]) batch.add(material, new T.TorusGeometry(s * .13, s * .035, 6, 14), at(k * s * .13, h + s * .07, 0, 0, .5, k * .5), b)
  })
}
