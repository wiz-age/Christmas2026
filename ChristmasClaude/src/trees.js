import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { firs, ground, random, TREE } from './layout.js'
import { lit, treeColor } from './glow.js'
import { instances, place } from './build.js'
import { needles } from './textures.js'

// 一根枝条：四段弯折的面片，根部贴着树干，梢部被雪压得下垂。
function branch(length, width, droop) {
  const p = [], uv = [], idx = [], N = 4
  for (let i = 0; i <= N; i++) {
    const t = i / N, x = t * length, y = .16 * length * t - droop * length * t * t
    for (const s of [-1, 0, 1]) { p.push(x, y - Math.abs(s) * width * .2, s * width * .5); uv.push(s * .5 + .5, t) }
  }
  for (let i = 0; i < N; i++) for (let k = 0; k < 2; k++) {
    const a = i * 3 + k
    idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
export function fir({ height, radius, rows, seed, low = .5, dense = 1 }) {
  const rnd = random(seed), parts = [], tips = []
  const m = new T.Matrix4(), out = new T.Vector3()
  for (let r = 0; r < rows; r++) {
    const t = r / (rows - 1), y = low + (height - low - .25) * t ** .93
    const reach = radius * (1 - t) ** .86 * (.92 + rnd() * .16) + .2
    const count = Math.max(4, Math.round((5 + reach * 4.2) * dense)), twist = rnd() * 6.28
    for (let k = 0; k < count; k++) {
      const a = twist + (k + (rnd() - .5) * .5) / count * Math.PI * 2, len = reach * (.86 + rnd() * .26)
      const g = branch(len, Math.min(1.35, .42 + len * .42), .3 + .16 * (1 - t) + rnd() * .1)
      m.copy(place(0, y + (rnd() - .5) * .16, 0, 0, a, .1 - .3 * (1 - t) + t * .5))
      g.applyMatrix4(m)
      // 法线朝外上方弯，整棵树受光像一个体积，不像一堆纸片。
      const p = g.attributes.position, n = g.attributes.normal, col = new Float32Array(p.count * 3)
      for (let i = 0; i < p.count; i++) {
        out.set(p.getX(i), 0, p.getZ(i))
        const d = out.length() / radius
        out.normalize().multiplyScalar(.75).add(new T.Vector3(n.getX(i), Math.abs(n.getY(i)), n.getZ(i)).multiplyScalar(.65)).normalize()
        n.setXYZ(i, out.x, out.y, out.z)
        const shade = .34 + .66 * Math.min(1, d / Math.max(.18, 1 - t) * 1.05)
        col.set([shade, shade, shade], i * 3)
      }
      g.setAttribute('color', new T.BufferAttribute(col, 3))
      parts.push(g)
      const tip = new T.Vector3(len * .93, .16 * len * .93 - .36 * len * .86, 0).applyMatrix4(m)
      tips.push(tip)
    }
  }
  const geometry = mergeGeometries(parts)
  for (const g of parts) g.dispose()
  return { geometry, tips }
}

export function firMaterial(map, snow = 1, green = 1) {
  const material = new T.MeshStandardMaterial({ map, vertexColors: true, alphaTest: .42, side: T.DoubleSide, roughness: .9 })
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vLeafN;\nvarying vec2 vLeafUV;\n' + shader.vertexShader.replace('#include <beginnormal_vertex>',
      '#include <beginnormal_vertex>\nvLeafN = normal;\nvLeafUV = uv;')
    shader.fragmentShader = 'varying vec3 vLeafN;\nvarying vec2 vLeafUV;\n' + shader.fragmentShader
      // 双面片背面不翻法线，否则树内侧会出现一块块发黑的面。
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\nnormal *= faceDirection;\n#endif')
      .replace('#include <color_fragment>', /* glsl */`
        #include <color_fragment>
        {
          float lump = sin(vLeafUV.y * 31. + vLeafN.x * 17.) * sin(vLeafUV.x * 23. + vLeafN.z * 13.) * .5 + .5;
          float pile = smoothstep(.3, .72, vLeafN.y * .8 + lump * .42 - abs(vLeafUV.x - .5) * .5);
          pile *= smoothstep(.08, .4, vLeafUV.y) * ${snow.toFixed(2)};
          diffuseColor.rgb = mix(diffuseColor.rgb * ${(.62 * green).toFixed(2)}, vec3(.78, .84, .93) * (.35 + .65 * vColor.r), pile);
        }`)
  }
  return lit(material, { bounce: green > 1 ? .7 : .62, base: green > 1 ? .01 : 0 })
}

export function forest(mobile) {
  const map = needles(), material = firMaterial(map), group = new T.Group()
  const kinds = [[6.6, 1.75, 17, 1], [7.8, 1.9, 20, 2], [5.4, 1.65, 14, 3]].map(([height, radius, rows, seed]) =>
    fir({ height, radius, rows, seed: seed * 101, dense: mobile ? .62 : .84 }).geometry)
  const trunk = new T.CylinderGeometry(.05, .15, 5, 6).translate(0, 2.3, 0)
  const bark = lit(new T.MeshStandardMaterial({ color: 0x35261b, roughness: .95 }))
  const list = mobile ? firs.filter((t, i) => Math.hypot(t.x, t.z) < 34 || i % 2) : firs
  const matrix = t => place(t.x, ground(t.x, t.z) - .22, t.z, 0, t.yaw, 0, t.s)
  for (let k = 0; k < 3; k++) for (const near of [true, false]) {
    const set = list.filter(t => t.kind === k && Math.hypot(t.x, t.z) < 33 === near)
    if (!set.length) continue
    const mesh = instances(kinds[k], material, set.map(matrix))
    mesh.castShadow = near
    mesh.receiveShadow = near
    group.add(mesh)
  }
  group.add(instances(trunk, bark, list.filter(t => Math.hypot(t.x, t.z) < 40).map(matrix)))
  return { group, map }
}

export function christmasTree(map, mobile) {
  const root = new T.Group(), rnd = random(1225)
  root.position.set(TREE.x, ground(TREE.x, TREE.z) - .1, TREE.z)
  const { geometry, tips } = fir({ height: TREE.h, radius: TREE.r + .1, rows: mobile ? 25 : 32, seed: 1225, low: .75, dense: mobile ? .95 : 1.3 })
  const body = new T.Mesh(geometry, firMaterial(map, .4, 1.5))
  body.castShadow = body.receiveShadow = true
  const trunk = new T.Mesh(new T.CylinderGeometry(.07, .26, TREE.h * .8, 9).translate(0, TREE.h * .38, 0), lit(new T.MeshStandardMaterial({ color: 0x3a291c, roughness: .95 })))
  root.add(body, trunk)

  // 彩灯沿螺旋线缠上去，点亮时从树底一路亮到树顶。
  const lights = [], phase = [], tint = []
  const colors = [0xffa22e, 0xffb84d, 0xff3524, 0x31e06b, 0x3f94ff, 0xffa22e].map(c => new T.Color(c))
  const total = mobile ? 420 : 760
  for (let i = 0; i < total; i++) {
    const t = i / total, h = .95 + (TREE.h - 1.5) * t ** .82
    const k = (h - .75) / (TREE.h - 1), r = (TREE.r + .1) * Math.max(.02, 1 - k) ** .86 * (.88 + rnd() * .16)
    const a = i * .213 + rnd() * .07
    lights.push(place(Math.cos(a) * r, h - .16 - .08 * r + (rnd() - .5) * .14, Math.sin(a) * r, 0, 0, 0, .75 + rnd() * .5))
    phase.push(h / TREE.h, rnd())
    tint.push(colors[Math.floor(rnd() * colors.length)])
  }
  const bulb = new T.SphereGeometry(.036, 7, 5)
  bulb.setAttribute('phase', new T.InstancedBufferAttribute(new Float32Array(phase), 2))
  const uniforms = { time: { value: 0 }, level: { value: 0 } }
  const bulbMaterial = new T.MeshBasicMaterial({ toneMapped: false })
  bulbMaterial.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = 'attribute vec2 phase;\nvarying vec2 vPhase;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPhase = phase;')
    shader.fragmentShader = 'varying vec2 vPhase;\nuniform float time, level;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', /* glsl */`
      float on = smoothstep(vPhase.x - .02, vPhase.x + .05, level * 1.12);
      float flash = exp(-pow((level * 1.12 - vPhase.x - .03) * 26., 2.)) * step(level, .999);
      float breathe = .66 + .34 * sin(time * (1.1 + vPhase.y * 1.7) + vPhase.y * 40.);
      outgoingLight = diffuseColor.rgb * (.035 + on * (4.6 * breathe) + flash * 14.);
      #include <opaque_fragment>`)
  }
  root.add(instances(bulb, bulbMaterial, lights, tint))

  // 玻璃球挂在枝梢，反射环境里真实的灯和雪。
  const balls = [], ballTint = [], skins = [0xb01a1a, 0xd29a35, 0xc9ced6, 0x1f5f8b, 0xb01a1a].map(c => new T.Color(c))
  for (const tip of tips) if (rnd() < (mobile ? .28 : .3)) {
    const s = .07 + rnd() * .055
    balls.push(place(tip.x * .97, tip.y - s - .05, tip.z * .97, 0, 0, 0, s))
    ballTint.push(skins[Math.floor(rnd() * skins.length)])
  }
  const glass = lit(new T.MeshStandardMaterial({ roughness: .1, metalness: .88, envMapIntensity: 2.4 }), { bounce: 1.1 })
  const ornaments = instances(new T.SphereGeometry(1, mobile ? 12 : 18, mobile ? 8 : 12), glass, balls, ballTint)
  root.add(ornaments)

  const shape = new T.Shape()
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? .2 : .5, a = i * Math.PI / 5
    shape[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r)
  }
  const starMaterial = new T.MeshBasicMaterial({ color: 0xffd06a, toneMapped: false })
  const star = new T.Mesh(new T.ExtrudeGeometry(shape, { depth: .09, bevelSize: .06, bevelThickness: .08, bevelSegments: 2 }).translate(0, 0, -.045), starMaterial)
  star.position.y = TREE.h + .28
  root.add(star)

  // 一盏真实点光负责金属球和豆豆身上的高光，雪面交给光照图。
  const lamp = new T.PointLight(treeColor, 0, 26, 1.6)
  lamp.position.set(1.1, 3.4, 3.9)
  root.add(lamp)
  const gold = new T.Color(1, .72, .28)
  function update(time, level) {
    uniforms.time.value = time
    uniforms.level.value = level
    const s = T.MathUtils.smoothstep(level, .93, 1)
    starMaterial.color.copy(gold).multiplyScalar(.1 + s * (6.4 + Math.sin(time * 2.1) * .7))
    star.rotation.y = Math.sin(time * .4) * .35
    lamp.intensity = level * 26
  }
  return { root, update, bulbs: total, ornaments: balls.length }
}
