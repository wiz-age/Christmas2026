import * as THREE from 'three'
import { texture } from './materials.js'
import { random } from './batch.js'

export const moon = new THREE.Vector3(-0.51, 0.434, -0.81).normalize()

const skyFragment = /* glsl */`
  uniform sampler2D night;
  uniform float t;
  uniform vec3 moon;
  varying vec3 direction;
  float hash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * .1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x),
      mix(hash(i+vec2(0,1)), hash(i+1.), f.x), f.y);
  }

  // The lower edge is sharp; emission diffuses upward. Sample moving folded
  // sheets along a sloping line of sight so their folds drift at different rates.
  vec3 ribbon(float a, float altitude, float phase, float speed) {
    float drift = t * speed + phase;
    float az = a + .29 * altitude + .022 * sin(drift*2. - 4.*altitude);
    float bend = sin(az*3. + drift) * .128 + sin(az*6. - drift*.82 + .75) * .068;
    float fold = az + .075*sin(az*9. - drift) + .043*sin(az*5.+1.1*drift);
    float arc = .297 + bend + .064*sin(fold*8.0+drift) + phase*.036;
    float detail = noise(vec2(fold*32., drift)) - .5;
    float height = altitude - arc - detail * .035;
    float fine = noise(vec2(fold*180.+drift, 7.3+height*1.9));
    float ray = .65 + .25 * fine + .19 * noise(vec2(az * 416. - 2.*drift, 1.));
    float edge = smoothstep(-.028, .035, height);
    float vertical = exp(-abs(height)*7.5) * edge * ray +
      .17*exp(-abs(height)*5.) + .29*exp(-abs(height)*30.);
    float strength = .25 + .75 * noise(vec2(az*5.+0.1, 1.+drift));
    strength *= .68 + .42 * sin(az*5. + .75*drift + .6);
    vec3 hue = mix(vec3(.029,.82,.47),vec3(.009,.43,.72), smoothstep(.0,.17,height));
    hue = mix(hue, vec3(.33,.09,.52), smoothstep(.13,.34,height));
    return hue * vertical * strength * (.81 + .38 * detail);
  }

  void main() {
    vec3 d = normalize(direction);
    float az = atan(d.x, -d.z);
    float h = asin(clamp(d.y, -1., 1.));
    vec2 uv = vec2(az * .15915494 + .55, max(0., h) * .63661977);
    vec3 starfield = exp2(texture2D(night, uv).rgb * 10.0 - 2.0);
    float horizon = exp(-max(h, 0.) * 6.2);
    vec3 color = mix(vec3(.0035,.010,.043), vec3(.027,.086,.21), exp(-max(h, 0.)*2.7));
    color += vec3(.153,.194,.29) * horizon;
    color += min(vec3(1.9), max(vec3(0.), starfield - .48) * vec3(.031,.049,.077));
    vec3 aurora = ribbon(az, h, .93, .072) + .46*ribbon(az, h, 4.5, -.044);
    color += aurora * smoothstep(.04,.18,h) * (1. - smoothstep(1.0,1.45,h)) *
      (1. - smoothstep(2.84,3.14,abs(az)));
    float r = length(d - moon);
    color += vec3(.60,.74,1.) * (.19 * exp(-r*9.) + .5 * exp(-r*45.));
    float disc = 1. - smoothstep(.015, .0175, r);
    vec3 sunlit = mix(vec3(1.4,1.6,1.7), vec3(3.8,3.7,3.2), noise(d.xy*350.));
    color = mix(color, sunlit, disc);
    gl_FragColor = vec4(color, 1.);
  }`

export async function atmosphere() {
  const [night, treeline] = await Promise.all([texture('sky/night.webp'), texture('sky/treeline.webp')])
  const root = new THREE.Group()
  const time = { value: 0 }
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, toneMapped: false,
    uniforms: { night: { value: night }, t: time, moon: { value: moon } },
    vertexShader: /* glsl */`
      varying vec3 direction;
      void main() {
        direction = position;
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww;
      }`,
    fragmentShader: skyFragment
  }))
  dome.frustumCulled = false
  dome.renderOrder = -10
  root.add(dome)

  const rng = random(131)
  for (let k = 0; k < 3; k++) {
    const far = k === 2
    const n = far ? 370 : 180, w = far ? 14 : 1
    const geo = new THREE.PlaneGeometry(1, 1, n, w)
    const { position, uv } = geo.attributes
    const colors = []
    for (let i = 0; i <= n; i++) {
      const a = Math.PI * 2 * i / n
      const base = 2.1 + 1.7 * Math.cos(7 * a + k) + Math.sin(4 * a) * 1.2
      const peak = 16 + Math.cos(4 * a + 1) * 4.3 + Math.sin(9 * a - 1.2) * 2.2 + rng() * 1.3
      for (let j = 0; j <= w; j++) {
        const f = j / w, idx = i + j * (n + 1)
        const r = far ? 72 - f * 22 + Math.cos(34 * a + 3 * f) * 2 : 29 + 10 * k + Math.sin(5 * a + k)
        const y = far ? peak * (1 - f) - 1 : base + k * 1.8 + 16 * (1 - f) - 2.3
        position.setXYZ(idx, -Math.sin(a) * r, y, Math.cos(a) * r)
        uv.setXY(idx, i / n * (k + 3) + k * 0.3, 1 - f)
        const slope = 0.68 + 0.35 * Math.sin(34 * a + 1.8 * f) + 0.11 * rng()
        const l = far ? slope * (1 - f * .82) : 1
        colors[idx * 3] = l
        colors[idx * 3 + 1] = l
        colors[idx * 3 + 2] = l
      }
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    const mat = new THREE.MeshBasicMaterial({
      map: far ? null : treeline, alphaTest: far ? 0 : 0.31, vertexColors: true,
      side: THREE.DoubleSide, color: far ? 0x7da4c9 : 0x42668c
    })
    root.add(new THREE.Mesh(geo, mat))
  }
  return { root, update(t) { time.value = t } }
}
