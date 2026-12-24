import * as THREE from 'three';

export interface SkyAndAuroraSystem {
  group: THREE.Group;
  update: (elapsed: number) => void;
}

export function createSkyAndAurora(isMobile: boolean): SkyAndAuroraSystem {
  const group = new THREE.Group();
  group.name = 'SkyAndAuroraGroup';

  // 1. Deep Nordic Night Sky Dome
  const skyGeo = new THREE.SphereGeometry(95, 32, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTopColor: { value: new THREE.Color('#030816') },
      uMidColor: { value: new THREE.Color('#091832') },
      uHorizonColor: { value: new THREE.Color('#142a4a') },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        col = mix(col, uTopColor, smoothstep(0.24, 0.78, h));
        // Subtle greenish-cyan atmospheric bounce near northern horizon
        float northGlow = smoothstep(0.1, -0.7, dir.z) * exp(-h * 4.5);
        col += vec3(0.03, 0.14, 0.14) * northGlow;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  group.add(new THREE.Mesh(skyGeo, skyMat));

  // 2. Twinkling Arctic Starfield
  const starCount = isMobile ? 900 : 1800;
  const starPositions = new Float32Array(starCount * 3);
  const starColors = new Float32Array(starCount * 3);
  const starSizes = new Float32Array(starCount);
  const starPhases = new Float32Array(starCount);

  const palette = [
    new THREE.Color('#ffffff'),
    new THREE.Color('#cde5ff'),
    new THREE.Color('#ffe7c7'),
    new THREE.Color('#a8d4ff'),
  ];

  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(0.1 + Math.random() * 0.9); // Keep above horizon
    const r = 82 + Math.random() * 8;

    starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPositions[i * 3 + 1] = r * Math.cos(phi);
    starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const c = palette[Math.floor(Math.random() * palette.length)];
    starColors[i * 3] = c.r;
    starColors[i * 3 + 1] = c.g;
    starColors[i * 3 + 2] = c.b;

    starSizes[i] = 1.2 + Math.pow(Math.random(), 2.2) * 3.4;
    starPhases[i] = Math.random() * Math.PI * 2;
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhases, 1));

  const starUniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
  };

  const starMat = new THREE.ShaderMaterial({
    uniforms: starUniforms,
    transparent: true,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
    vertexShader: `
      attribute float aSize;
      attribute float aPhase;
      uniform float uTime;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        vColor = color;
        vTwinkle = 0.65 + 0.35 * sin(uTime * 1.8 + aPhase);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPixelRatio * (180.0 / max(-mv.z, 1.0));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float alpha = smoothstep(0.5, 0.06, d) * vTwinkle;
        gl_FragColor = vec4(vColor, alpha);
      }
    `,
  });
  group.add(new THREE.Points(starGeo, starMat));

  // 3. Textured Luminous Arctic Moon + Atmospheric Halo (fog: false so it never turns dull grey!)
  const moonPos = new THREE.Vector3(26, 29, -46);
  const moonCanvas = document.createElement('canvas');
  moonCanvas.width = 256;
  moonCanvas.height = 256;
  const mCtx = moonCanvas.getContext('2d')!;
  const mGrad = mCtx.createRadialGradient(112, 108, 12, 128, 128, 128);
  mGrad.addColorStop(0.0, '#fffdf5');
  mGrad.addColorStop(0.75, '#e8f1ff');
  mGrad.addColorStop(1.0, '#c6d8f2');
  mCtx.fillStyle = mGrad;
  mCtx.fillRect(0, 0, 256, 256);
  // Subtle maria / lunar craters
  const craters: [number, number, number, number][] = [
    [92, 96, 36, 0.14],
    [152, 118, 28, 0.12],
    [118, 158, 32, 0.1],
    [168, 76, 18, 0.11],
    [74, 146, 20, 0.09],
  ];
  for (const [cx, cy, cr, ca] of craters) {
    const cg = mCtx.createRadialGradient(cx, cy, cr * 0.2, cx, cy, cr);
    cg.addColorStop(0, `rgba(128, 152, 188, ${ca})`);
    cg.addColorStop(1, 'rgba(128, 152, 188, 0)');
    mCtx.fillStyle = cg;
    mCtx.beginPath();
    mCtx.arc(cx, cy, cr, 0, Math.PI * 2);
    mCtx.fill();
  }
  const moonTex = new THREE.CanvasTexture(moonCanvas);
  moonTex.colorSpace = THREE.SRGBColorSpace;

  const moonCore = new THREE.Mesh(
    new THREE.SphereGeometry(2.15, 24, 24),
    new THREE.MeshBasicMaterial({ map: moonTex, fog: false })
  );
  moonCore.position.copy(moonPos);
  group.add(moonCore);

  const haloCanvas = document.createElement('canvas');
  haloCanvas.width = 256;
  haloCanvas.height = 256;
  const hCtx = haloCanvas.getContext('2d')!;
  const hGrad = hCtx.createRadialGradient(128, 128, 14, 128, 128, 128);
  hGrad.addColorStop(0, 'rgba(235, 245, 255, 0.65)');
  hGrad.addColorStop(0.28, 'rgba(170, 212, 255, 0.26)');
  hGrad.addColorStop(0.68, 'rgba(90, 145, 230, 0.06)');
  hGrad.addColorStop(1, 'rgba(40, 80, 160, 0.0)');
  hCtx.fillStyle = hGrad;
  hCtx.fillRect(0, 0, 256, 256);

  const moonHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(haloCanvas),
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      fog: false,
    })
  );
  moonHalo.position.copy(moonPos);
  moonHalo.scale.set(22, 22, 1);
  group.add(moonHalo);

  // 4. Multi-Curtain Custom GLSL Aurora Borealis Ribbons
  const auroraUniforms = {
    uTime: { value: 0 },
  };

  function createAuroraRibbon(
    curvePoints: THREE.Vector3[],
    height: number,
    phaseOffset: number,
    intensity: number,
    tintShift: number
  ): THREE.Mesh {
    const curve = new THREE.CatmullRomCurve3(curvePoints);
    const segU = isMobile ? 72 : 120;
    const segV = 18;

    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const p = curve.getPoint(u);
        // Gentle flare upward like magnetic field lines
        const flareZ = v * 2.2;
        positions.push(p.x, p.y + v * height, p.z - flareZ);
        uvs.push(u, v);
      }
    }

    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * (segU + 1) + iu;
        const b = a + 1;
        const c = (iv + 1) * (segU + 1) + iu;
        const d = c + 1;
        indices.push(a, b, d, a, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: auroraUniforms.uTime,
        uPhase: { value: phaseOffset },
        uIntensity: { value: intensity },
        uTintShift: { value: tintShift },
      },
      transparent: true,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        uniform float uTime;
        uniform float uPhase;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 pos = position;
          float wave = sin(uv.x * 9.5 + uTime * 0.42 + uPhase) * 2.1
                     + cos(uv.x * 16.0 - uTime * 0.28 + uPhase * 1.4) * 1.05;
          pos.z += wave * (0.45 + uv.y * 0.75);
          pos.x += cos(uv.x * 6.0 + uTime * 0.25 + uPhase) * 1.1 * uv.y;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uPhase;
        uniform float uIntensity;
        uniform float uTintShift;
        varying vec2 vUv;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash(i);
          float b = hash(i + vec2(1.0, 0.0));
          float c = hash(i + vec2(0.0, 1.0));
          float d = hash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float amp = 0.5;
          for (int i = 0; i < 4; i++) {
            v += amp * noise(p);
            p *= 2.05;
            amp *= 0.5;
          }
          return v;
        }

        void main() {
          // Vertical curtain rays stretched strongly along Y
          float t = uTime * 0.16 + uPhase;
          float rayCoord = vUv.x * 14.0 + fbm(vec2(vUv.x * 3.5 + t, vUv.y * 0.8)) * 2.1;
          float rays = fbm(vec2(rayCoord, vUv.y * 1.35 - uTime * 0.12));
          float fineStreaks = pow(noise(vec2(vUv.x * 46.0 + t * 2.2, vUv.y * 1.2)), 1.5);
          float curtain = smoothstep(0.24, 0.85, rays * 0.78 + fineStreaks * 0.36);

          // Crisp luminous lower edge fading softly up into violet sky
          float bottomEdge = smoothstep(0.0, 0.16, vUv.y);
          float topFade = pow(1.0 - vUv.y, 1.65);
          float endFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);

          // Classic Arctic Aurora spectrum: bright emerald-mint -> teal -> violet-magenta
          vec3 emerald = vec3(0.20, 0.98, 0.66);
          vec3 cyan = vec3(0.14, 0.80, 0.88);
          vec3 violet = vec3(0.56, 0.28, 0.96);
          vec3 magenta = vec3(0.84, 0.25, 0.68);

          vec3 col = mix(emerald, cyan, smoothstep(0.15, 0.52, vUv.y));
          col = mix(col, mix(violet, magenta, uTintShift), smoothstep(0.45, 0.92, vUv.y));

          // Extra glowing ribbon rim right at the lower ionization frontier
          float lowerRim = exp(-pow((vUv.y - 0.12) / 0.085, 2.0)) * 0.55;
          col += vec3(0.32, 1.0, 0.72) * lowerRim;

          float alpha = curtain * bottomEdge * topFade * endFade * uIntensity;
          gl_FragColor = vec4(col * (0.95 + lowerRim), alpha);
        }
      `,
    });

    return new THREE.Mesh(geo, mat);
  }

  // Primary sweeping ribbon arching dramatically above the cabin & Christmas tree
  group.add(
    createAuroraRibbon(
      [
        new THREE.Vector3(-48, 12, -38),
        new THREE.Vector3(-22, 15.5, -31),
        new THREE.Vector3(-2, 17.5, -29),
        new THREE.Vector3(20, 15, -34),
        new THREE.Vector3(46, 13, -44),
      ],
      19.5,
      0.0,
      0.86,
      0.25
    )
  );

  // Secondary higher curtain adding layered 3D depth
  group.add(
    createAuroraRibbon(
      [
        new THREE.Vector3(-42, 18, -50),
        new THREE.Vector3(-12, 22, -42),
        new THREE.Vector3(14, 20.5, -45),
        new THREE.Vector3(44, 17, -54),
      ],
      22,
      2.3,
      0.62,
      0.72
    )
  );

  // Delicate foreground overhead wisp visible when looking upward
  group.add(
    createAuroraRibbon(
      [
        new THREE.Vector3(-30, 21, -18),
        new THREE.Vector3(-6, 25, -14),
        new THREE.Vector3(18, 23, -20),
        new THREE.Vector3(36, 19, -28),
      ],
      14,
      4.5,
      0.42,
      0.48
    )
  );

  function update(elapsed: number) {
    auroraUniforms.uTime.value = elapsed;
    starUniforms.uTime.value = elapsed;
  }

  return { group, update };
}
