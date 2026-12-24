import * as T from 'three'
import { DOUDOU, cabin, ground, random, toLocal } from './layout.js'
import { snowSurface } from './snowmat.js'

// 脚印：把每一步当作一个“印章”画进跟随玩家的俯视高度图。
// R = 压痕深度，G = 挤出来的雪沿，MAX 混合保证反复踩踏不会被抹平。
const STATIC = 760, LIVE = 420
const stamp = {
  vertex: /* glsl */`
    attribute vec4 at;
    attribute vec2 kind;
    uniform vec3 view;
    varying vec2 vP;
    flat varying float vKind;
    void main() {
      vec2 size = kind.x > 1.5 ? vec2(.09, .62) : vec2(.13, .24);
      vP = position.xy * size;
      vKind = kind.x;
      float c = cos(at.z), s = sin(at.z);
      vec2 q = vec2(vP.x * kind.y, vP.y);
      vec2 world = at.xy + vec2(q.x * c - q.y * s, -q.x * s - q.y * c);
      gl_Position = vec4((world - view.xy) * view.z * 2., 0., at.w > 0. ? 1. : -1.);
    }`,
  fragment: /* glsl */`
    varying vec2 vP;
    flat varying float vKind;
    void main() {
      float d, tread = 0.;
      if (vKind > 1.5) d = max(abs(vP.x) / .036, abs(vP.y) / .6);
      else if (vKind > .5) { vec2 k = vP / vec2(.062, .088); d = pow(dot(k * k, k * k), .25); }
      else {
        vec2 p = vP + vec2(.012 * sin(vP.y * 9.), 0.);
        d = min(length((p - vec2(0., .048)) / vec2(.056, .098)), length((p + vec2(-.004, .092)) / vec2(.045, .06)));
        tread = .16 * step(.5, fract(vP.y * 34.));
      }
      float depth = smoothstep(1.16, .8, d) * (1. - tread);
      float rim = smoothstep(1.95, 1.12, d) * step(vKind, 1.5) + smoothstep(2., 1.1, d) * step(1.5, vKind) * .6;
      gl_FragColor = vec4(depth, rim, 0., 1.);
    }`,
}

export function footprints(renderer, mobile) {
  const span = mobile ? 24 : 36, size = mobile ? 1024 : 2048
  const target = new T.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter })
  target.texture.anisotropy = 8
  const count = STATIC + LIVE
  const at = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4)
  const kind = new T.InstancedBufferAttribute(new Float32Array(count * 2), 2)
  const g = new T.InstancedBufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  g.setAttribute('at', at)
  g.setAttribute('kind', kind)
  g.instanceCount = count
  const view = { value: new T.Vector3(1e6, 0, 1 / span) }
  const mesh = new T.Mesh(g, new T.ShaderMaterial({
    vertexShader: stamp.vertex, fragmentShader: stamp.fragment, uniforms: { view }, side: T.DoubleSide,
    blending: T.CustomBlending, blendEquation: T.MaxEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor,
    depthTest: false, depthWrite: false, toneMapped: false,
  }))
  mesh.frustumCulled = false
  const camera = new T.OrthographicCamera()
  let used = 0, live = 0, dirty = true
  const put = (i, x, z, yaw, type, mirror) => {
    at.setXYZW(i, x, z, yaw, 1)
    kind.setXY(i, type, mirror)
  }
  // 镇上先有人走过：进屋的、绕树的、拖雪橇的，还有豆豆自己的小圆脚印。
  const rnd = random(77)
  const trail = (points, type = 0) => {
    let side = 1, left = 0
    for (let i = 1; i < points.length; i++) {
      const [x0, z0] = points[i - 1], [x1, z1] = points[i]
      const len = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(-(x1 - x0), -(z1 - z0))
      const step = type === 2 ? 1.12 : type === 1 ? .3 : .64
      for (let s = left; s < len && used < STATIC; s += step) {
        const j = type === 2 ? 0 : (rnd() - .5) * .07, w = type === 2 ? .27 : type === 1 ? .15 : .105
        const cx = x0 + (x1 - x0) * s / len, cz = z0 + (z1 - z0) * s / len
        const nx = Math.cos(yaw), nz = -Math.sin(yaw)
        if (type === 2) for (const k of [-1, 1]) used < STATIC && put(used++, cx + nx * w * k, cz + nz * w * k, yaw, 2, 1)
        else { put(used++, cx + nx * (w * side + j), cz + nz * (w * side + j), yaw + side * .1 + j, type, side); side = -side }
      }
    }
  }
  trail([[-1.3, 30], [-1.1, 20], [-1.6, 12], [-3.4, 7.4], [-7.6, 1.6]])
  trail([[1.4, 29], [1.6, 21], [4.8, 18.9]])
  trail([[-4.7, 17.5], [-1.9, 15.3], [-.6, 11], [1.8, 7.6]])
  trail([[4.4, 5.2], [6.4, 1], [4.6, -4.6], [1, -8], [.4, -20], [0, -25]])
  trail([[-7.6, .4], [-4.5, -3.6], [-.4, -6.4]])
  trail([[.5, 31], [.35, 20], [.7, 11.5], [2.5, 8]], 2)
  trail([[5.4, 9.6], [4.5, 7.5], [DOUDOU.x + .1, DOUDOU.z + .55]], 1)

  function add(x, z, yaw, side) {
    put(STATIC + live, x, z, yaw, 0, side)
    live = (live + 1) % LIVE
    at.needsUpdate = kind.needsUpdate = dirty = true
  }
  function update(x, z) {
    const cx = Math.round(x / 3) * 3, cz = Math.round(z / 3) * 3
    if (!dirty && view.value.x === cx && view.value.y === cz) return
    view.value.set(cx, cz, 1 / span)
    renderer.setRenderTarget(target)
    renderer.setClearColor(0, 1)
    renderer.clear()
    renderer.render(mesh, camera)
    renderer.setRenderTarget(null)
    dirty = false
  }
  return { add, update, uniforms: { printMap: { value: target.texture }, printView: view }, texel: span / size, span, preset: used }
}

export function snowGround(noiseMap, prints, mobile) {
  const n = mobile ? 170 : 280, half = 100
  const position = new Float32Array((n + 1) ** 2 * 3), index = []
  const warp = t => Math.sign(t) * (Math.abs(t) * 27 + Math.abs(t) ** 4 * (half - 27))
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const x = warp(i / n * 2 - 1), z = warp(j / n * 2 - 1)
    const [lx, lz] = toLocal(cabin, x, z), under = Math.abs(lx) < cabin.w / 2 - .02 && Math.abs(lz) < cabin.d / 2 - .02
    position.set([x, ground(x, z) - (under ? .7 : 0), z], (j * (n + 1) + i) * 3)
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * (n + 1) + i, b = a + 1, c = a + n + 1
    index.push(a, c, b, b, c, c + 1)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(position, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  const mesh = new T.Mesh(g, snowSurface(noiseMap, prints))
  mesh.receiveShadow = true
  return mesh
}
