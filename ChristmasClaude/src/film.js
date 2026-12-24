import * as T from 'three'

// 镰仓那套胶片管线的雪夜版：半浮点线性渲染 → 半分辨率接触遮蔽与灯光雾 → 五级辉光 → 软肩曲线。
const vertex = 'varying vec2 screenUV; void main() { screenUV = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }'
const shared = /* glsl */`
  varying vec2 screenUV;
  uniform sampler2D frame;
  uniform vec2 pixel;
  float noise(vec2 p) { return fract(52.982 * fract(dot(p, vec2(.06711056, .00583715)))); }
  float luma(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
`
const LAMPS = 12
const airShader = ao => shared + /* glsl */`
  uniform sampler2D zBuffer;
  uniform vec2 lens, planes;
  uniform vec4 lampAt[${LAMPS}];
  uniform vec3 lampColor[${LAMPS}];
  uniform vec3 vertical;
  uniform float eyeHeight, haze;
  // 半分辨率采样必须落回真正取到的那颗深度纹素中心，否则斜面会出条纹。
  vec3 positionAt(vec2 p) {
    ivec2 cell = clamp(ivec2(floor(p / pixel + .01)), ivec2(0), textureSize(zBuffer, 0) - 1);
    float z = texelFetch(zBuffer, cell, 0).r;
    float depth = planes.x * planes.y / (planes.y - z * (planes.y - planes.x));
    return vec3(((vec2(cell) + .5) * pixel * 2. - 1.) * lens, -1.) * depth;
  }
  vec3 edge(vec3 p, vec2 dp) {
    vec3 l = p - positionAt(screenUV - dp), r = positionAt(screenUV + dp) - p;
    return abs(l.z) < abs(r.z) ? l : r;
  }
  void main() {
    vec3 p = positionAt(screenUV);
    float away = length(p);
    vec3 ray = p / away;
    float phase = noise(gl_FragCoord.xy), shade = 0.;
    ${ao ? /* glsl */`
    if (away < 42.) {
      vec3 n = normalize(cross(edge(p, vec2(pixel.x, 0.)), edge(p, vec2(0., pixel.y))));
      float a = phase * 6.28318, radius = min(.85, .2 + away * .045);
      vec2 dir = vec2(cos(a), sin(a));
      for (int i = 0; i < 10; i++) {
        float t = (float(i) + .75) / 10.;
        vec2 st = screenUV + dir * (pixel * 1.7 + radius * t * t / (lens * -2. * p.z));
        dir = mat2(-.73737, .67549, -.67549, -.73737) * dir;
        vec3 diff = positionAt(st) - p;
        float len = max(.0001, length(diff));
        shade += max(0., dot(n, diff) / len - .11) * (1. - smoothstep(0., radius * 1.4, len));
      }
      shade = min(.6, shade * .2) * (1. - smoothstep(20., 42., away));
    }` : ''}
    // 点光在均匀雾里的单次散射有解析解，不用步进就能得到路灯光晕。
    vec3 glow = vec3(0.);
    float span = min(away, 90.);
    for (int i = 0; i < ${LAMPS}; i++) {
      vec3 q = -lampAt[i].xyz;
      float b = dot(ray, q), s = 1. / sqrt(max(dot(q, q) - b * b, .012));
      // 离灯越远衰得越快，光晕收在灯边，不会把整片天空染黄。
      float tight = 1. / (1. + .22 / (s * s));
      glow += lampColor[i] * (lampAt[i].w * s * tight * (atan((span + b) * s) - atan(b * s)));
    }
    float low = exp(-max(0., eyeHeight + dot(vertical, p)) * .12);
    float mass = 1. - exp(-min(away, 150.) * .0042 * haze * (.35 + .65 * low));
    vec3 mist = vec3(.009, .019, .04) * mass;
    gl_FragColor = vec4(glow * haze + mist, (1. - shade) * (1. - mass * .7));
  }
`
const halation = shared + /* glsl */`
  uniform float isolate;
  vec3 fetch(vec2 d) {
    vec3 col = texture2D(frame, screenUV + pixel * d).rgb;
    if (isolate > .5) {
      float peak = max(col.r, max(col.g, col.b));
      col *= max(0., peak - .72) / (peak + .001);
    }
    return min(col, vec3(18.));
  }
  void main() {
    vec3 col = fetch(vec2(0.)) * .24;
    col += (fetch(vec2(1., 1.)) + fetch(vec2(-1., 1.)) + fetch(vec2(1., -1.)) + fetch(vec2(-1., -1.))) * .116;
    col += (fetch(vec2(2.12, 0.)) + fetch(vec2(-2.12, 0.)) + fetch(vec2(0., -2.12)) + fetch(vec2(0., 2.12))) * .074;
    gl_FragColor = vec4(col, 1.);
  }
`
const finish = shared + /* glsl */`
  uniform sampler2D air, g0, g1, g2, g3, g4;
  uniform float seconds, exposure, fade;
  vec3 filmCurve(vec3 x) {
    vec3 c = (x * (2.51 * x + .035)) / (x * (2.43 * x + .59) + .165);
    float peak = max(c.r, max(c.g, c.b));
    return mix(c, vec3(peak), .2 * smoothstep(.88, 1.03, peak));
  }
  void main() {
    vec2 q = screenUV - .5;
    float r2 = dot(q, q);
    vec2 ca = q * r2 * .003;
    vec3 col = texture2D(frame, screenUV).rgb;
    col.r = texture2D(frame, screenUV + ca).r;
    col.b = texture2D(frame, screenUV - ca).b;
    vec4 light = texture2D(air, screenUV);
    col = min(col, vec3(30.)) * light.a + light.rgb;
    vec3 bloom = texture2D(g0, screenUV).rgb * .1 + texture2D(g1, screenUV).rgb * .085 + texture2D(g2, screenUV).rgb * .07;
    bloom += texture2D(g3, screenUV).rgb * .06 + texture2D(g4, screenUV).rgb * .07;
    col += bloom * vec3(1.05, .94, .86);
    col *= exposure * (1. - .72 * r2 - .3 * r2 * r2);
    col = filmCurve(max(vec3(0.), col));
    float l = luma(col);
    col = mix(vec3(l), col, 1.1);
    // 暗部留一点蓝，夜里才不会死黑；亮部偏暖，冷暖反差主要靠这里拉开。
    col *= mix(vec3(.9, .985, 1.16), vec3(1.03, 1., .965), smoothstep(.06, .5, l));
    col = col + vec3(.003, .007, .0165) * (1. - smoothstep(.02, .42, l));
    col = sRGBTransferOETF(vec4(clamp(col, 0., 1.), 1.)).rgb;
    float t = floor(seconds * 24.);
    float g = noise(gl_FragCoord.xy + vec2(11., 29.) * mod(t, 83.)) + noise(gl_FragCoord.yx + vec2(19., 6.) * mod(t, 147.)) - 1.;
    col += g * (.009 + .011 * (1. - l));
    gl_FragColor = vec4(col * fade, 1.);
  }
`
function pass(fragmentShader, extra = {}) {
  const material = new T.ShaderMaterial({
    vertexShader: vertex, fragmentShader, depthTest: false, depthWrite: false, blending: T.NoBlending, toneMapped: false,
    uniforms: { frame: { value: null }, pixel: { value: new T.Vector2() } },
  })
  for (const [name, value] of Object.entries(extra)) material.uniforms[name] = { value }
  return material
}

export function film(renderer, scene, camera, mobile, sources) {
  const hdr = () => new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false })
  const gl = renderer.getContext()
  const available = [...gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)]
  const frame = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType, samples: available.find(n => n <= (mobile ? 2 : 4)) ?? 0,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  })
  const air = hdr(), bloom = Array.from({ length: 5 }, hdr)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  const screen = new T.Mesh(geometry), ortho = new T.OrthographicCamera()
  screen.frustumCulled = false
  const list = sources.slice(0, LAMPS)
  while (list.length < LAMPS) list.push({ at: new T.Vector3(0, -999, 0), color: new T.Color(0), power: 0 })
  const fog = pass(airShader(!mobile), {
    zBuffer: frame.depthTexture, lens: new T.Vector2(), planes: new T.Vector2(camera.near, camera.far),
    lampAt: list.map(() => new T.Vector4()), lampColor: list.map(s => s.color), vertical: new T.Vector3(), eyeHeight: 0, haze: 1,
  })
  const glow = pass(halation, { isolate: 0 })
  const output = pass(finish, {
    air: air.texture, seconds: 0, exposure: 1, fade: 1,
    ...Object.fromEntries(bloom.map((b, i) => [`g${i}`, b.texture])),
  })
  const p = new T.Vector3()
  function draw(material, input, target) {
    material.uniforms.frame.value = input.texture
    material.uniforms.pixel.value.set(1 / input.width, 1 / input.height)
    screen.material = material
    renderer.setRenderTarget(target)
    renderer.render(screen, ortho)
  }
  function resize(w, h) {
    frame.setSize(w, h)
    air.setSize(Math.ceil(w / 2), Math.ceil(h / 2))
    for (const layer of bloom) layer.setSize(w = Math.ceil(w / 2), h = Math.ceil(h / 2))
  }
  function render(seconds, { exposure = 1, haze = 1, fade = 1 } = {}) {
    renderer.setRenderTarget(frame)
    renderer.render(scene, camera)
    const u = fog.uniforms
    u.lens.value.set(1 / camera.projectionMatrix.elements[0], 1 / camera.projectionMatrix.elements[5])
    u.vertical.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse)
    u.eyeHeight.value = camera.position.y
    u.haze.value = haze
    list.forEach((s, i) => {
      p.copy(s.at).applyMatrix4(camera.matrixWorldInverse)
      u.lampAt.value[i].set(p.x, p.y, p.z, s.power)
    })
    draw(fog, frame, air)
    for (let i = 0; i < bloom.length; i++) {
      glow.uniforms.isolate.value = i ? 0 : 1
      draw(glow, i ? bloom[i - 1] : frame, bloom[i])
    }
    Object.assign(output.uniforms.seconds, { value: seconds })
    output.uniforms.exposure.value = exposure
    output.uniforms.fade.value = fade
    draw(output, frame, null)
  }
  return { resize, render, samples: frame.samples }
}
