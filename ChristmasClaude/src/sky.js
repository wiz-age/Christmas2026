import * as T from 'three'
import { fbm } from './textures.js'

export const moonDir = new T.Vector3(-.52, .5, -.42).normalize()

const curtain = /* glsl */`
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D noiseMap;
  uniform float time;
  // 贴图噪声是分段插值的，直接用会露出方格；五次曲线重采样后才平滑。
  float n(vec2 p) {
    p = p * 256. + .5;
    vec2 i = floor(p), f = fract(p);
    f = f * f * f * (f * (f * 6. - 15.) + 10.);
    return textureLod(noiseMap, (i + f - .5) / 256., 0.).r;
  }
  void main() {
    float az = (vUv.x - .5) * 6.2831853, el = vUv.y * vUv.y * 1.5707963;
    vec3 sum = vec3(0.);
    // 每一道帘幕：一条起伏的底边，向上拉出长短不一的光柱；底边锐、顶端散。
    for (int i = 0; i < 5; i++) {
      float k = float(i), seed = k * .173 + .09;
      float slow = time * (.0016 + k * .0004);
      float bend = n(vec2(az * .055 + seed + slow, seed * 3.1)) - .5;
      float ripple = n(vec2(az * .21 - slow * 2., seed * 5.7 + slow)) - .5;
      // 帘子打褶：方位角先被自己的弯曲扭一下，光柱会在褶皱处变密。
      float a = az + bend * .9 + ripple * .34 + (el - .4) * (.22 - k * .07);
      float foot = .19 + k * .105 + bend * .95 + ripple * .17;
      float rays = .5 * n(vec2(a * .33 + seed * 2., slow * 3.)) + .32 * n(vec2(a * 1.05 - slow * 4., seed)) + .18 * n(vec2(a * 2.9 + slow * 6., seed * 1.7));
      rays = smoothstep(.36, .7, rays);
      float reach = .16 + .34 * rays + .1 * k * .4;
      float t = (el - foot) / reach;
      float body = smoothstep(-.05, .035, t) * exp(-max(t, 0.) * 2.6);
      float patchy = smoothstep(.36, .62, n(vec2(az * .09 + seed * 4.3 - slow, seed * 7.)));
      vec3 tint = mix(vec3(.13, 1., .4), vec3(.07, .72, .66), smoothstep(.12, .7, t));
      tint = mix(tint, vec3(.55, .2, .85), smoothstep(.55, 1.5, t));
      tint += vec3(.55, .08, .3) * smoothstep(.06, -.03, t);
      sum += tint * body * (.14 + rays * 1.05) * patchy * (1. - k * .13);
    }
    float north = smoothstep(-.35, .55, cos(az));
    sum *= .5 * north * smoothstep(.04, .16, el) * smoothstep(1.5, .9, el);
    gl_FragColor = vec4(sum, 1.);
  }
`
const dome = /* glsl */`
  varying vec3 vDir;
  uniform sampler2D aurora, noiseMap;
  uniform vec3 moon;
  uniform float time, stars;
  float hash(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  void main() {
    vec3 d = normalize(vDir);
    float up = max(d.y, 0.);
    vec3 col = mix(vec3(.016, .034, .078), vec3(.003, .0075, .026), pow(up, .5));
    col += vec3(.022, .019, .02) * exp(-up * 11.);
    vec2 uv = vec2(atan(d.x, -d.z) / 6.2831853 + .5, sqrt(asin(clamp(d.y, 0., 1.)) / 1.5707963));
    vec3 light = textureLod(aurora, uv, 0.).rgb;
    col += light * .5;
    if (stars > .5) {
      vec3 g = d * 190.;
      vec3 cell = floor(g);
      float r = hash(cell);
      if (r > .9925) {
        vec3 c = cell + .5 + (vec3(hash(cell + 7.), hash(cell + 13.), hash(cell + 29.)) - .5) * .6;
        float dist = length(cross(d, c / 190.)) * 190.;
        float twinkle = .72 + .28 * sin(time * (1.5 + r * 900.) + r * 6000.);
        float mag = pow(hash(cell + 3.), 5.);
        vec3 tint = mix(vec3(.72, .84, 1.), vec3(1., .87, .7), hash(cell + 5.));
        col += tint * smoothstep(.36, 0., dist) * (.12 + 2.3 * mag) * twinkle * smoothstep(.04, .22, d.y);
      }
    }
    float m = dot(d, moon);
    col += vec3(.62, .75, 1.) * (.014 * pow(max(m, 0.), 24.) + .05 * pow(max(m, 0.), 420.));
    float disc = smoothstep(.99955, .99966, m);
    col = mix(col, vec3(2.5, 2.65, 2.8) * (.7 + .3 * textureLod(noiseMap, d.xy * 7., 1.).r), disc);
    gl_FragColor = vec4(col, 1.);
  }
`

export function sky(renderer, noiseMap, mobile) {
  const target = new T.WebGLRenderTarget(mobile ? 1024 : 2048, mobile ? 256 : 448, { type: T.HalfFloatType, depthBuffer: false })
  target.texture.wrapS = T.RepeatWrapping
  const uniforms = { noiseMap: { value: noiseMap }, time: { value: 0 } }
  const quad = new T.Mesh(new T.BufferGeometry(), new T.ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: curtain, uniforms, depthTest: false, depthWrite: false, toneMapped: false,
  }))
  quad.geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  quad.frustumCulled = false
  const camera = new T.OrthographicCamera()
  const domeMaterial = new T.ShaderMaterial({
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.);
        gl_Position = p.xyww;
      }`,
    fragmentShader: dome, side: T.BackSide, depthWrite: false, toneMapped: false,
    uniforms: { aurora: { value: target.texture }, noiseMap: uniforms.noiseMap, moon: { value: moonDir }, time: uniforms.time, stars: { value: 1 } },
  })
  const mesh = new T.Mesh(new T.SphereGeometry(50, 48, 24), domeMaterial)
  mesh.frustumCulled = false
  mesh.renderOrder = 50
  let frame = 0
  function update(time, force) {
    uniforms.time.value = time
    // 极光变化很慢，隔两帧更新一次肉眼看不出来。
    if (!force && frame++ % 3) return
    renderer.setRenderTarget(target)
    renderer.render(quad, camera)
    renderer.setRenderTarget(null)
  }
  return { mesh, update, stars: domeMaterial.uniforms.stars }
}

// 远山：极坐标网格 + 脊状噪声，陡坡露岩、缓坡挂雪。
export function mountains() {
  const A = 300, R = 40, size = 256
  const f = fbm(size, 6, 6, 51)
  const position = [], color = [], index = []
  const at = (a, r) => f[(Math.floor(r) & 255) * size + (Math.floor(a) & 255)]
  for (let j = 0; j <= R; j++) for (let i = 0; i <= A; i++) {
    const t = i / A * Math.PI * 2, k = j / R, r = 88 + k * 190
    const u = i % A / A * 256, n = at(u * 2, j * 4.3), n2 = at(u * 5, j * 9.7 + 60), fine = at(u * 11, j * 23 + 90)
    const north = .55 + .45 * Math.max(0, Math.cos(t))
    const profile = Math.pow(Math.sin(Math.min(1, k * 1.12) * Math.PI * .5), 1.35)
    const ridge = (1 - Math.abs(n * 2 - 1)) ** 2.6, spur = (1 - Math.abs(n2 * 2 - 1)) ** 2
    position.push(Math.sin(t) * r, 3 + profile * (4 + 62 * ridge * north + 24 * spur * (.35 + ridge) + fine * 9), -Math.cos(t) * r)
  }
  for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) {
    const a = j * (A + 1) + i, b = a + 1, c = a + A + 1, d = c + 1
    index.push(a, b, c, b, d, c)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  const n = g.attributes.normal
  for (let i = 0; i < n.count; i++) {
    const s = Math.min(1, Math.max(0, (Math.abs(n.getY(i)) - .26) * 2.7))
    color.push(.09 + .7 * s, .1 + .76 * s, .13 + .84 * s)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  return new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: .95, side: T.DoubleSide }))
}
