import * as T from 'three'
import { CHURCH, houses, lamps, openings, openingWorld, TREE } from './layout.js'

// 雪夜里真正的主光是几十扇窗和路灯，逐个开实时光源谁也跑不动。
// 开场时用一次全屏 pass 把它们对雪面的直接照度和房屋遮挡算进俯视光照图：
// RGB = 窗户与路灯，A = 圣诞树彩灯（单独存，点亮时直接乘系数）。
export const AREA = { x: 0, z: -2, w: 64, d: 92 }
export const treeColor = new T.Color(1, .53, .2)

export const glow = {
  glowMap: { value: null },
  glowArea: { value: new T.Vector4(AREA.x, AREA.z, 1 / AREA.w, 1 / AREA.d) },
  glowTree: { value: new T.Vector4(treeColor.r, treeColor.g, treeColor.b, 0) },
  glowFire: { value: 1 },
}

export function lightTable() {
  const table = []
  for (const b of [...houses, CHURCH]) {
    for (const o of openings(b)) {
      const w = openingWorld(b, o)
      if (o.door && !b.open && b !== CHURCH) continue
      const power = o.door ? 3.1 : b === CHURCH ? 1.7 : b.open ? 2.2 : 1.55
      table.push({ x: w.x + w.nx * .06, y: Math.max(.35, o.y), z: w.z + w.nz * .06, nx: w.nx, nz: w.nz, w: w.w, power: power * w.w * w.h })
    }
  }
  for (const l of lamps) table.push({ x: l.x, y: l.y, z: l.z, nx: 0, nz: 0, w: .12, power: 5.4 })
  return table
}

const fragment = (n, m) => /* glsl */`
  precision highp float;
  varying vec2 vUv;
  uniform vec4 area;
  uniform vec4 lightA[${n}], lightB[${n}];
  uniform vec4 boxA[${m}], boxB[${m}];
  uniform vec3 tree;
  float open(vec3 p, vec3 q) {
    for (int i = 0; i < ${m}; i++) {
      vec4 a = boxA[i], b = boxB[i];
      mat2 r = mat2(a.z, a.w, -a.w, a.z);
      vec3 o = vec3(r * (p.xz - a.xy), p.y).xzy, e = vec3(r * (q.xz - a.xy), q.y).xzy;
      vec3 d = e - o;
      d += vec3(equal(d, vec3(0.))) * 1e-5;
      vec3 lo = (vec3(-b.x, -1., -b.y) - o) / d, hi = (vec3(b.x, b.z, b.y) - o) / d;
      vec3 t0 = min(lo, hi), t1 = max(lo, hi);
      float near = max(max(t0.x, t0.y), max(t0.z, 0.)), far = min(min(t1.x, t1.y), min(t1.z, .995));
      if (near < far) return 0.;
    }
    return 1.;
  }
  void main() {
    vec3 p = vec3((vUv.x - .5) / area.z + area.x, 0., (vUv.y - .5) / area.w + area.y);
    vec3 sum = vec3(0.);
    for (int i = 0; i < ${n}; i++) {
      vec3 at = lightA[i].xyz;
      vec2 n = lightB[i].xy;
      bool lamp = dot(n, n) < .1;
      vec3 v = at - p;
      if (dot(v, v) > 520.) continue;
      if (!lamp && dot(n, -v.xz) <= 0.) continue;
      float e = 0.;
      for (int k = 0; k < 4; k++) {
        float u = (float(k) - 1.5) * .25 * lightB[i].z;
        vec3 q = at + vec3(-n.y * u, float(k % 2) * .3 - .15, n.x * u);
        vec3 l = q - p;
        float d2 = dot(l, l) + .16;
        float d = sqrt(d2);
        float emit = lamp ? 1. : max(0., dot(n, -l.xz) / d);
        e += emit * l.y / d / d2 * open(p, q);
      }
      vec3 tint = lamp ? vec3(1., .66, .32) : vec3(1., .54, .2);
      sum += tint * (e * .25 * lightA[i].w);
    }
    float t = 0.;
    for (int k = 0; k < 7; k++) {
      float h = .9 + float(k) * 1.45;
      float a = float(k) * 2.4;
      vec3 q = tree + vec3(cos(a), 0., sin(a)) * (2.6 - float(k) * .32) + vec3(0., h, 0.);
      vec3 l = q - p;
      float d2 = dot(l, l) + .9;
      t += (l.y + .35) / sqrt(d2) / d2 * open(p, q) * 2.6;
    }
    // 压掉远处拖得很长的尾巴，光池才有边界，池外交给冷色的月光。
    float l = dot(sum, vec3(.3, .6, .1));
    sum *= l / (l + .05);
    gl_FragColor = vec4(min(sum, vec3(14.)), t * t / (t + .06));
  }
`

export function bakeGlow(renderer, mobile) {
  const table = lightTable()
  const boxes = [...houses, CHURCH]
  const scale = mobile ? 7 : 12
  const target = new T.WebGLRenderTarget(AREA.w * scale, AREA.d * scale, {
    type: T.HalfFloatType, depthBuffer: false, generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter,
  })
  const material = new T.ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: fragment(table.length, boxes.length),
    depthTest: false, depthWrite: false, toneMapped: false, blending: T.NoBlending,
    uniforms: {
      area: glow.glowArea,
      lightA: { value: table.map(l => new T.Vector4(l.x, l.y, l.z, l.power)) },
      lightB: { value: table.map(l => new T.Vector4(l.nx, l.nz, l.w, 0)) },
      boxA: { value: boxes.map(b => new T.Vector4(b.x, b.z, Math.cos(b.rot), Math.sin(b.rot))) },
      boxB: { value: boxes.map(b => new T.Vector4(b.w / 2 - .03, b.d / 2 - .03, b.h + b.rise * .55, 0)) },
      tree: { value: new T.Vector3(TREE.x, 0, TREE.z) },
    },
  })
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  const start = performance.now()
  renderer.setRenderTarget(target)
  renderer.render(mesh, new T.OrthographicCamera())
  renderer.setRenderTarget(null)
  geometry.dispose()
  material.dispose()
  glow.glowMap.value = target.texture
  return { lights: table.length, size: [target.width, target.height], ms: performance.now() - start }
}

export const glowChunk = /* glsl */`
  uniform sampler2D glowMap;
  uniform vec4 glowArea, glowTree;
  uniform float glowFire;
  vec3 glowAt(vec2 xz, float lod) {
    vec2 uv = (xz - glowArea.xy) * glowArea.zw + .5;
    vec2 edge = smoothstep(vec2(0.), vec2(.03), uv) * smoothstep(vec2(0.), vec2(.03), 1. - uv);
    vec4 g = textureLod(glowMap, uv, lod);
    return (g.rgb + glowTree.rgb * g.a * glowTree.w) * edge.x * edge.y;
  }
`

// 给普通 PBR 材质补上来自雪面的暖色反弹。side 面取偏移后的高层 mip，
// 近似“窗光先落到雪地、再弹回墙和树”的那一次间接光。
export function lit(material, { bounce = .5, indoor = false, base = 0 } = {}) {
  const previous = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    previous?.call(material, shader, renderer)
    Object.assign(shader.uniforms, glow)
    if (!shader.vertexShader.includes('varying vec3 vGlowPos')) {
      shader.vertexShader = 'varying vec3 vGlowPos;\n' + shader.vertexShader.replace('#include <project_vertex>', /* glsl */`
        #include <project_vertex>
        vec4 glowWorld = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          glowWorld = instanceMatrix * glowWorld;
        #endif
        vGlowPos = (modelMatrix * glowWorld).xyz;
      `)
      shader.fragmentShader = 'varying vec3 vGlowPos;\n' + glowChunk + shader.fragmentShader
    }
    const add = indoor ? /* glsl */`
      reflectedLight.indirectDiffuse *= .1;
      float warmth = .5 + .5 * glowFire;
      reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.6, .37, .2) * (.56 * warmth);
    ` : /* glsl */`
      vec3 glowN = inverseTransformDirection(normal, viewMatrix);
      float glowH = max(0., vGlowPos.y - ${base.toFixed(2)});
      vec3 warm = glowAt(vGlowPos.xz + glowN.xz * (.7 + glowH * .5), 3.4);
      reflectedLight.indirectDiffuse += diffuseColor.rgb * warm * (${bounce.toFixed(3)} * (.72 - .28 * glowN.y) * exp(-glowH * .2));
    `
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + add)
  }
  const key = `lit-${bounce}-${indoor}-${base}`
  const inherited = material.customProgramCacheKey?.bind(material)
  material.customProgramCacheKey = () => key + (previous ? inherited?.() ?? '' : '')
  return material
}
