import * as T from 'three'
import { lamps, ground, random } from './layout.js'
import { instances, place } from './build.js'

export function lampGlass() {
  const mesh = instances(new T.CylinderGeometry(.115, .085, .36, 10), new T.MeshBasicMaterial({ color: new T.Color(7.5, 4.1, 1.5), toneMapped: false }),
    lamps.map(l => place(l.x, ground(l.x, l.z) + 3.09, l.z)))
  return mesh
}

export function chimneySmoke(sources, noiseMap) {
  const each = 13, rnd = random(301), seed = [], at = []
  for (const s of sources) for (let i = 0; i < each; i++) { at.push(s.x, s.y, s.z, i / each); seed.push(rnd(), rnd()) }
  const g = new T.InstancedBufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  g.setAttribute('at', new T.InstancedBufferAttribute(new Float32Array(at), 4))
  g.setAttribute('seed', new T.InstancedBufferAttribute(new Float32Array(seed), 2))
  g.instanceCount = at.length / 4
  const uniforms = { time: { value: 0 }, noiseMap: { value: noiseMap } }
  const mesh = new T.Mesh(g, new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: /* glsl */`
      attribute vec4 at;
      attribute vec2 seed;
      uniform float time;
      varying vec2 vP;
      varying float vA, vT;
      void main() {
        float t = fract(at.w + time * .055);
        vec3 p = at.xyz + vec3(t * t * 3.4 + sin(time * .4 + seed.x * 6.) * t * .5, t * 5.2, -t * .9 + (seed.y - .5) * t);
        vec4 mv = viewMatrix * vec4(p, 1.);
        mv.xy += position.xy * (.2 + 1.35 * t);
        vA = smoothstep(0., .12, t) * pow(1. - t, 1.6);
        vT = t;
        gl_Position = projectionMatrix * mv;
        vP = position.xy;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vP;
      varying float vA, vT;
      uniform sampler2D noiseMap;
      uniform float time;
      void main() {
        float n = texture2D(noiseMap, vP * .13 + vec2(vT * .7, -time * .01)).r;
        float a = smoothstep(1., .1, length(vP) + (n - .5) * .9) * vA * .34;
        gl_FragColor = vec4(mix(vec3(.085, .07, .064), vec3(.034, .043, .062), smoothstep(0., .5, vT)), a);
      }`,
  }))
  mesh.frustumCulled = false
  mesh.renderOrder = 55
  return { mesh, uniforms }
}

// 豆豆不进月光阴影图，脚下放一块软影，免得每帧重画整片树林的阴影。
export function contact(x, z, radius, strength = .55) {
  const mesh = new T.Mesh(new T.PlaneGeometry(radius * 2, radius * 2).rotateX(-Math.PI / 2), new T.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    uniforms: { strength: { value: strength } },
    vertexShader: 'varying vec2 vP; void main() { vP = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 vP; uniform float strength; void main() { gl_FragColor = vec4(.004, .006, .012, pow(max(0., 1. - length(vP)), 1.5) * strength); }',
  }))
  mesh.position.set(x, ground(x, z) + .012, z)
  return mesh
}
