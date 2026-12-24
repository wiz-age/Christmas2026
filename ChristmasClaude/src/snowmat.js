import * as T from 'three'
import { cabin, random } from './layout.js'
import { glow, glowChunk } from './glow.js'

// 新雪材质：细颗粒法线 + 脚印压痕 + 雪晶闪点，光照图负责所有暖光。
export function snowSurface(noiseMap, prints) {
  const material = new T.MeshStandardMaterial({ color: 0xe4ebf6, roughness: .84 })
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, glow, prints.uniforms, { noiseMap: { value: noiseMap } })
    shader.vertexShader = 'varying vec3 vGlowPos;\n' + shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nvGlowPos = (modelMatrix * vec4(transformed, 1.)).xyz;')
    shader.fragmentShader = /* glsl */`
      varying vec3 vGlowPos;
      uniform sampler2D noiseMap, printMap;
      uniform vec3 printView;
      float snowPit, snowRim;
      vec3 snowN;
      ${glowChunk}
      float printHeight(vec2 uv) { vec2 p = texture2D(printMap, uv).rg; return p.g * .3 * (1. - p.r) - p.r; }
    ` + shader.fragmentShader
      .replace('#include <normal_fragment_maps>', /* glsl */`
        #include <normal_fragment_maps>
        {
          vec2 w = vGlowPos.xz;
          float away = length(vViewPosition);
          float near = 1. - smoothstep(5., 26., away);
          vec3 a = texture2D(noiseMap, w * .11).rgb, ax = texture2D(noiseMap, w * .11 + vec2(.0039, 0.)).rgb, az = texture2D(noiseMap, w * .11 + vec2(0., .0039)).rgb;
          vec3 b = texture2D(noiseMap, w * .9).rgb, bx = texture2D(noiseMap, w * .9 + vec2(.0039, 0.)).rgb, bz = texture2D(noiseMap, w * .9 + vec2(0., .0039)).rgb;
          vec2 slope = vec2(ax.g - a.g, az.g - a.g) * 1.15 + vec2(bx.b - b.b, bz.b - b.b) * .55 * near;
          vec2 uv = (w - printView.xy) * printView.z + .5;
          vec2 inside = smoothstep(vec2(.5), vec2(.46), abs(uv - .5));
          float mask = inside.x * inside.y;
          snowPit = snowRim = 0.;
          if (mask > 0.) {
            vec2 e = vec2(printView.z * ${(prints.texel * 1.1).toFixed(5)}, 0.);
            float hx = printHeight(uv + e.xy) - printHeight(uv - e.xy), hz = printHeight(uv + e.yx) - printHeight(uv - e.yx);
            slope += vec2(hx, hz) * ${(.052 / (prints.texel * 2.2)).toFixed(3)} * mask * .62;
            vec2 p = texture2D(printMap, uv).rg * mask;
            snowPit = p.r; snowRim = p.g;
          }
          vec3 up = inverseTransformDirection(normal, viewMatrix);
          snowN = normalize(up - vec3(slope.x, 0., slope.y));
          normal = normalize((viewMatrix * vec4(snowN, 0.)).xyz);
        }
      `)
      .replace('#include <lights_fragment_end>', /* glsl */`
        #include <lights_fragment_end>
        {
          vec2 w = vGlowPos.xz;
          vec3 here = glowAt(w, 0.);
          // 光照图没有方向，用亮度梯度反推“光从哪边来”，脚印才有明暗面。
          vec3 lum = vec3(.3, .6, .1);
          float gx = dot(glowAt(w + vec2(.45, 0.), 2.) - glowAt(w - vec2(.45, 0.), 2.), lum);
          float gz = dot(glowAt(w + vec2(0., .45), 2.) - glowAt(w - vec2(0., .45), 2.), lum);
          float level = dot(glowAt(w, 2.), lum) + .004;
          vec3 toward = normalize(vec3(clamp(vec2(gx, gz) / level * 2.3, -2.4, 2.4), 1.).xzy);
          float relief = max(0., dot(snowN, toward)) / max(.34, toward.y);
          vec3 warm = here * mix(1., relief, .8) * (1. - snowPit * .42);
          reflectedLight.indirectDiffuse += diffuseColor.rgb * RECIPROCAL_PI * warm * 1.05;
          reflectedLight.directDiffuse *= 1. - snowPit * .3;
          // 薄雪沿会透一点光。
          reflectedLight.indirectDiffuse += diffuseColor.rgb * (snowRim * (1. - snowPit)) * (warm * .06 + vec3(.004, .007, .012));
          float away = length(vViewPosition);
          vec3 eye = normalize(vViewPosition);
          float grain = texture2D(noiseMap, w * .43).a;
          float facet = fract(grain * 17. + dot(eye, vec3(5.1, 3.7, 4.3)) * 1.4);
          float spark = step(.982, grain) * smoothstep(.86, .99, facet) * (1. - smoothstep(3., 15., away));
          reflectedLight.directSpecular += spark * (warm * 1.7 + reflectedLight.directDiffuse * 9.);
        }
      `)
  }
  return material
}

// 飘雪：盒子跟着相机走、粒子在盒内取模循环，永远只有眼前这一批。
export function snowfall(mobile) {
  const count = mobile ? 3600 : 11000, rnd = random(91)
  const seed = new Float32Array(count * 4)
  for (let i = 0; i < seed.length; i++) seed[i] = rnd()
  const g = new T.InstancedBufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  g.setAttribute('seed', new T.InstancedBufferAttribute(seed, 4))
  g.instanceCount = count
  const uniforms = {
    ...glow, time: { value: 0 }, amount: { value: 1 },
    room: { value: new T.Vector4(cabin.x, cabin.z, cabin.d / 2 + .2, cabin.w / 2 + .2) },
  }
  const mesh = new T.Mesh(g, new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, toneMapped: false,
    // 雪花会散射身后的光，用“加亮 + 少量遮挡”，逆着极光也不会变成黑点。
    blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */`
      attribute vec4 seed;
      uniform float time, amount;
      uniform vec4 room;
      varying vec2 vP;
      varying vec3 vCol;
      varying float vA;
      ${glowChunk}
      void main() {
        vec3 box = vec3(30., 15., 30.);
        float fall = .55 + seed.w * .75;
        vec3 p = seed.xyz * box;
        p.y -= time * fall;
        p.x += time * .22 + sin(time * (.5 + seed.w) + seed.x * 40.) * .3;
        p.z += cos(time * (.4 + seed.z * .7) + seed.y * 40.) * .26;
        vec3 corner = cameraPosition - box * vec3(.5, .42, .5);
        p = mod(p - corner, box) + corner;
        vec3 edge = abs(p - (corner + box * .5)) / (box * .5);
        vec4 mv = viewMatrix * vec4(p, 1.);
        float dist = -mv.z;
        float size = mix(.0085, .021, seed.y * seed.y) * (1. + .5 * smoothstep(1.4, .35, dist));
        // 远处的雪不能小于一个像素，否则会闪；放大多少就减多少透明度。
        float least = dist * .00125;
        vA = min(1., size / least);
        size = max(size, least);
        vP = position.xy;
        mv.xy += position.xy * size;
        vec2 inRoom = abs(p.xz - room.xy);
        bool hidden = seed.w * .999 > amount || (inRoom.x < room.z && inRoom.y < room.w && p.y < 5.);
        gl_Position = hidden ? vec4(2., 2., 2., 1.) : projectionMatrix * mv;
        vec3 warm = glowAt(p.xz, 2.5) * exp(-max(p.y - .5, 0.) * .23);
        vCol = vec3(.085, .11, .155) + warm * .2;
        vA *= smoothstep(1., .74, max(edge.x, edge.z)) * smoothstep(.22, .7, dist) * smoothstep(1., .8, edge.y) * .82;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vP;
      varying vec3 vCol;
      varying float vA;
      void main() {
        float a = smoothstep(1., .15, dot(vP, vP)) * vA;
        if (a < .004) discard;
        gl_FragColor = vec4(vCol * a, a * .22);
      }`,
  }))
  mesh.frustumCulled = false
  mesh.renderOrder = 60
  return { mesh, uniforms, count }
}
