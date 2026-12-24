import * as THREE from 'three'
import { random } from './batch.js'

function billboards(positions, params, uniforms, vertex, fragment, additive = true) {
  const geom = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry())
  geom.setAttribute('origin', new THREE.InstancedBufferAttribute(new Float32Array(positions), 3))
  geom.setAttribute('data', new THREE.InstancedBufferAttribute(new Float32Array(params), 4))
  geom.instanceCount = positions.length / 3
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, toneMapped: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: /* glsl */`
      attribute vec3 origin;
      attribute vec4 data;
      uniform float time;
      uniform float pulse;
      varying vec2 coord;
      varying vec4 tint;
      void main() {
        coord = position.xy * 2.;
        ${vertex}
        vec4 mv = viewMatrix * vec4(center, 1.);
        mv.xy += position.xy * diameter;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 coord;
      varying vec4 tint;
      void main() {
        float r2 = dot(coord, coord);
        if (r2 > 1.) discard;
        ${fragment}
      }`
  })
  const mesh = new THREE.Mesh(geom, material)
  mesh.frustumCulled = false
  return mesh
}

export function weather(glows, chimneys, mobile) {
  const rng = random(1224)
  const root = new THREE.Group()
  const uniforms = { time: { value: 0 }, pulse: { value: 0 } }
  const points = [], colors = []
  for (const [x, y, z, hex, size, power] of glows) {
    const c = new THREE.Color(hex).multiplyScalar(power)
    points.push(x, y, z)
    colors.push(c.r, c.g, c.b, size)
  }
  const glow = billboards(points, colors, uniforms, /* glsl */`
    vec3 center = origin + normalize(cameraPosition - origin) * min(.15, data.w * .23);
    float flicker = .90 + .1*sin(2.3*time + dot(origin, vec3(13.,24.,18.)));
    float shine = 1. + (1. - smoothstep(2.6,3.,length(origin.xz))) * pulse * 1.7;
    vec2 diameter = vec2(data.w * (.8 + .2*shine));
    tint = vec4(data.rgb * flicker * shine, 1.);`, /* glsl */`
    float halo = exp(-r2 * 7.) * .26 + .8 * exp(-r2*44.) + .065*(1.-r2)*(1.-r2);
    gl_FragColor = vec4(tint.rgb, halo);`)
  glow.renderOrder = 3
  root.add(glow)

  const flakes = [], seeds = []
  for (let i = 0; i < (mobile ? 1820 : 2940); i++) {
    flakes.push(rng() * 27, rng() * 13, rng() * 27)
    seeds.push(rng(), rng(), rng(), rng())
  }
  const snow = billboards(flakes, seeds, uniforms, /* glsl */`
    vec3 center = origin;
    center.y = mod(origin.y - time * (.45 + data.y * .86), 13.) - .14;
    center.x += time * .215 + .31*sin(.84*time + 100.*data.z) + .07*cos(2.*time+origin.y);
    center.z += .29*cos(time + 90.*data.w);
    center.xz = mod(center.xz - cameraPosition.xz + 13.5, 27.) + cameraPosition.xz - 13.5;
    float dist = distance(center, cameraPosition);
    float fade = smoothstep(.28, 1.65, dist) * (1. - smoothstep(11., 13.4, dist)) * smoothstep(.0,.15,center.y);
    float defocus = 1. - smoothstep(.3, 2.8, dist);
    vec2 diameter = (.016 + .039*data.x*data.x + .039*defocus) * vec2(.94, 1. + .25*data.y);
    vec3 snow = mix(vec3(.78,1.,1.36), vec3(1.66,1.15,.69), 1.-smoothstep(1.,3.7,length(center.xz)));
    tint = vec4(snow, fade * (.24 + .46*data.x) * (1. - .86*defocus));`, /* glsl */`
    gl_FragColor = vec4(tint.rgb, tint.a * (1. - smoothstep(.08, .91, r2)));`, false)
  snow.renderOrder = 4
  root.add(snow)

  const plumes = [], noise = []
  for (const p of chimneys) {
    for (let i = 0; i < 13; i++) {
      plumes.push(...p)
      noise.push(i / 13, rng(), rng(), rng())
    }
  }
  const smoke = billboards(plumes, noise, uniforms, /* glsl */`
    float age = fract(data.x + time * .097);
    vec3 center = origin + vec3(age*age*3.0+sin(data.z*23.+time)*age*.38, age*4.2, data.z*age);
    vec2 diameter = vec2(.65 + age * 2.4) * (.82+.6*data.y);
    tint = vec4(.32,.38,.51, .11 * (1.-age) * (1.-age));`, /* glsl */`
    gl_FragColor = vec4(tint.rgb, tint.a * (1. - smoothstep(0., .91, r2)));`, false)
  root.add(smoke)
  return { root, update(t, pulse) { uniforms.time.value = t; uniforms.pulse.value = pulse } }
}
