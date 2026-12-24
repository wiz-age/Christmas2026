import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DOUDOU, ground, random } from './layout.js'
import { lit } from './glow.js'
import { Batch, place } from './build.js'
import { gifts } from './cabin.js'

const { clamp, lerp, smoothstep, damp } = T.MathUtils
const base = import.meta.env.BASE_URL

// 12/10 的豆豆 + 12/21 的动捕。原片是抱球深蹲再举过头顶，这里把球换成礼物盒。
export async function doudou() {
  const [gltf, motion] = await Promise.all([
    new GLTFLoader().loadAsync(base + 'doudou/doudou.glb'),
    fetch(base + 'doudou/motion.json').then(r => r.json()),
  ])
  const root = new T.Group(), body = gltf.scene, part = name => body.getObjectByName(name)
  root.position.set(DOUDOU.x, ground(DOUDOU.x, DOUDOU.z) - .035, DOUDOU.z)
  root.rotation.y = DOUDOU.yaw
  root.scale.setScalar(DOUDOU.scale)
  root.add(body)

  const led = new T.MeshBasicMaterial({ color: new T.Color(.5, 3.4, 4.2), toneMapped: false })
  const core = new T.MeshBasicMaterial({ color: new T.Color(4, 2.2, .8), toneMapped: false })
  const shell = lit(new T.MeshPhysicalMaterial({ color: 0xefe6d6, roughness: .34, clearcoat: .7, clearcoatRoughness: .18 }), { bounce: .75 })
  const brass = lit(new T.MeshStandardMaterial({ color: 0xc8954a, metalness: .9, roughness: .28, envMapIntensity: 1.6 }), { bounce: 1 })
  const visor = lit(new T.MeshPhysicalMaterial({ color: 0x07090c, roughness: .12, clearcoat: 1, clearcoatRoughness: .05 }), { bounce: .3 })
  const cloth = lit(new T.MeshStandardMaterial({ vertexColors: true, roughness: .92 }), { bounce: .9 })
  body.traverse(o => {
    if (!o.isMesh) return
    const name = o.material.name
    o.material = /Eye/.test(o.name) || /LED/.test(name) ? led : /Heart_Core|Bulb/.test(name) ? core : /Brass/.test(name) ? brass : /Visor/.test(name) ? visor : shell
    o.castShadow = true
    o.receiveShadow = true
  })

  const torso = part('Pip_Torso_Pivot'), head = part('Pip_Head_Pivot')
  part('Pip_Antenna_Pivot').visible = false
  const batch = new Batch(), red = 0xb3231d, white = 0xf2ece0
  // 圣诞帽：越往上越向后弯，末端是发光的天线灯泡。
  const rings = 14, spine = i => { const t = i / rings; return new T.Vector3(.07 * t * t, .285 + .27 * t - .1 * t * t, -.02 - .2 * t * t) }
  const p = [], uv = [], idx = [], seg = 24
  for (let i = 0; i <= rings; i++) for (let k = 0; k <= seg; k++) {
    const c = spine(i), r = .152 * (1 - i / rings) ** .8 + .012, a = k / seg * Math.PI * 2, tilt = .55 * (i / rings) ** 1.5
    p.push(c.x + Math.cos(a) * r * 1.12, c.y + Math.sin(a) * r * Math.sin(tilt), c.z + Math.sin(a) * r * .92 * Math.cos(tilt))
    uv.push(k / seg, i / rings)
    if (i < rings && k < seg) { const q = i * (seg + 1) + k; idx.push(q, q + seg + 1, q + 1, q + 1, q + seg + 1, q + seg + 2) }
  }
  const hat = new T.BufferGeometry()
  hat.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  hat.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  hat.setIndex(idx)
  hat.computeVertexNormals()
  batch.add(cloth, hat, null, red)
  batch.add(cloth, new T.TorusGeometry(.15, .034, 10, 32).rotateX(Math.PI / 2), place(0, .292, -.02, 0, 0, 0, [1.12, 1, .92]), white)
  head.add(batch.build())
  const pom = new T.Mesh(new T.SphereGeometry(.042, 16, 12), core)
  pom.position.copy(spine(rings))
  head.add(pom)
  // 围巾
  batch.add(cloth, new T.TorusGeometry(.142, .036, 10, 32).rotateX(Math.PI / 2), place(0, .368, .004, .06, 0, 0, [1.1, 1.1, 1]), red)
  for (const [y, z, r] of [[.31, .163, .1], [.235, .185, .02]]) batch.box(cloth, .068, .1, .022, place(.115, y, z - .01, r, .45, .1), red)
  batch.box(cloth, .07, .022, .024, place(.119, .19, .176, 0, .45, .1), white)
  torso.add(batch.build())

  const gift = new T.Group()
  gifts(batch, cloth, [[0, -.12, 0, .27, 0]])
  gift.add(batch.build())
  root.add(gift)

  const arms = ['L', 'R'].map(k => {
    const pivot = part(`Pip_Arm_Pivot_${k}`), arm = part(`Pip_Arm_${k}`), hand = part(`Pip_Hand_${k}`), stretch = new T.Group()
    pivot.add(stretch)
    stretch.add(arm)
    return { pivot, stretch, hand, side: k === 'L' ? -1 : 1 }
  })
  const curious = [part('Eye_Curious_L'), part('Eye_Curious_R')], joy = [-1, 1].map(k => {
    // 高兴时的 ^ ^：两段半圆弧，替掉原工程里没法导出的曲线对象。
    const e = new T.Mesh(new T.TorusGeometry(.036, .0115, 8, 20, Math.PI), led)
    e.position.set(k * .082, .136, .172)
    head.add(e)
    return e
  })
  const torsoY = torso.position.y
  for (const e of curious) e.userData.tall = e.scale.y

  // 礼物举到最高点时撒一把金色光点。
  const N = 70, rnd = random(7), seed = new Float32Array(N * 3).map(() => rnd())
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(seed, 3))
  const spark = new T.Points(g, new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false,
    uniforms: { age: { value: 9 }, scale: { value: 1 } },
    vertexShader: /* glsl */`
      uniform float age, scale;
      varying float vA;
      void main() {
        float a = position.x * 6.283, up = .5 + position.y * .9, t = age * (.7 + position.z * .5);
        vec3 p = vec3(cos(a) * (.25 + position.z * .5) * t, up * t - .62 * t * t, sin(a) * (.25 + position.z * .5) * t);
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        vA = smoothstep(1.7, .3, t) * step(0., age) * (.6 + .4 * sin(age * 30. + position.x * 90.));
        gl_PointSize = scale * (5. + 9. * position.z) / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: 'varying float vA; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(5., 2.7, .8) * pow(max(0., 1. - d), 2.) * vA, 1.); }',
  }))
  spark.frustumCulled = false
  spark.position.set(0, .95, .28)
  root.add(spark)

  const { curves, frames, fps } = motion, length = frames / fps
  const sample = (key, t) => {
    const f = (t * fps) % frames, i = Math.floor(f), k = f - i
    return lerp(curves[key][i], curves[key][(i + 1) % frames], k)
  }
  const target = new T.Vector3(), from = new T.Vector3(), z = new T.Vector3(0, 0, 1), dir = new T.Vector3()
  let face = 0
  function update(dt, time, viewer, pixels) {
    const p = sample('pelvis', time), lean = sample('lean', time), side = sample('side', time)
    const up = clamp((sample('ballUp', time) + .058) / .586, 0, 1)
    torso.position.y = torsoY - (1 - p) * .088
    torso.scale.set(1 + (1 - p) * .05, 1 - (1 - p) * .1, 1 + (1 - p) * .05)
    torso.rotation.set(lean * .4, 0, side * .7)
    // 看着走近的人；举起礼物时跟着抬头。
    const dx = viewer.x - root.position.x, dz = viewer.z - root.position.z
    const yaw = Math.atan2(dx, dz) - DOUDOU.yaw, near = Math.hypot(dx, dz) < 9 && Math.abs(yaw) < 1.3
    face = damp(face, near ? clamp(yaw, -.62, .62) : 0, 3, dt)
    head.rotation.set(-lean * .3 - smoothstep(up, .35, 1) * .2, face, Math.sin(time * 1.3) * .03)
    const clear = smoothstep(up, .1, .5) * (1 - smoothstep(up, .74, 1))
    gift.position.set(0, .33 + .67 * up - (1 - p) * .05, .33 + (sample('ballFront', time) - .29) * .3 + clear * .06 - .1 * up)
    gift.rotation.x = -.16 + .16 * up
    body.updateMatrixWorld(true)
    for (const { pivot, stretch, hand, side: s } of arms) {
      from.copy(pivot.position)
      target.set(s * .158, 0, 0).applyEuler(gift.rotation).add(gift.position)
      root.localToWorld(target)
      torso.worldToLocal(target)
      dir.copy(target).sub(from)
      const l = dir.length()
      pivot.quaternion.setFromUnitVectors(z, dir.normalize())
      stretch.scale.z = l / .205
      hand.position.z = l
    }
    const happy = up > .55, blink = time % 3.7 < .11
    for (const e of joy) e.visible = happy
    for (const e of curious) { e.visible = !happy; e.scale.y = e.userData.tall * (blink ? .12 : 1) }
    const cycle = time % length, peak = 47 / fps
    spark.material.uniforms.age.value = cycle > peak ? (cycle - peak) : 9
    spark.material.uniforms.scale.value = pixels / 900
    core.color.setRGB(4, 2.2, .8).multiplyScalar(.75 + .3 * Math.sin(time * 2.4))
  }
  return { root, update, length, frames }
}
