import * as THREE from 'three';
import { getGroundHeight } from '../scene/createSnowGround';
import { PBRMaterialLibrary } from '../scene/pbrStudio';

export interface SnowfallSystem {
  group: THREE.Group;
  update: (elapsed: number, focusPos: THREE.Vector3) => void;
}

/**
 * Draws a soft 6-branch dendritic snow crystal + bokeh halo for close snowflakes.
 */
function createDendriticSnowflakeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(64, 64, 3, 64, 64, 60);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.95)');
  grad.addColorStop(0.35, 'rgba(232, 244, 255, 0.55)');
  grad.addColorStop(0.75, 'rgba(195, 222, 255, 0.14)');
  grad.addColorStop(1.0, 'rgba(195, 222, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  // Subtle 6-spoke crystal core
  ctx.save();
  ctx.translate(64, 64);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -34);
    ctx.moveTo(0, -18);
    ctx.lineTo(-9, -26);
    ctx.moveTo(0, -18);
    ctx.lineTo(9, -26);
    ctx.stroke();
    ctx.rotate(Math.PI / 3);
  }
  ctx.restore();

  return new THREE.CanvasTexture(canvas);
}

export function createSnowfall(isMobile: boolean, pbr: PBRMaterialLibrary): SnowfallSystem {
  const group = new THREE.Group();
  group.name = 'SnowfallAndMistSystem';

  const flakeTex = createDendriticSnowflakeTexture();
  const pixelRatio = Math.min(window.devicePixelRatio, isMobile ? 1.5 : 2);

  function buildLayer(
    count: number,
    boxSize: [number, number, number],
    sizeRange: [number, number],
    fallSpeed: number,
    opacity: number
  ) {
    const offsets = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const speeds = new Float32Array(count);
    const phases = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      offsets[i * 3] = (Math.random() - 0.5) * boxSize[0];
      offsets[i * 3 + 1] = Math.random() * boxSize[1];
      offsets[i * 3 + 2] = (Math.random() - 0.5) * boxSize[2];

      sizes[i] = sizeRange[0] + Math.random() * (sizeRange[1] - sizeRange[0]);
      speeds[i] = fallSpeed * (0.72 + Math.random() * 0.56);
      phases[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(offsets, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    const uniforms = {
      uTime: { value: 0 },
      uFocus: { value: new THREE.Vector3() },
      uBox: { value: new THREE.Vector3(boxSize[0], boxSize[1], boxSize[2]) },
      uMap: { value: flakeTex },
      uPixelRatio: { value: pixelRatio },
      uOpacity: { value: opacity },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float aSize;
        attribute float aSpeed;
        attribute float aPhase;
        uniform float uTime;
        uniform vec3 uFocus;
        uniform vec3 uBox;
        uniform float uPixelRatio;
        varying float vAlpha;
        varying float vSpin;

        void main() {
          vec3 p = position;
          p.y = mod(p.y - uTime * aSpeed, uBox.y);
          p.x += sin(uTime * 0.65 + aPhase + p.y * 0.45) * 0.76 + uTime * 0.24;
          p.z += cos(uTime * 0.52 + aPhase * 1.3 + p.y * 0.35) * 0.62;

          vec3 rel = p;
          rel.x = mod(p.x - uFocus.x + uBox.x * 0.5, uBox.x) - uBox.x * 0.5 + uFocus.x;
          rel.z = mod(p.z - uFocus.z + uBox.z * 0.5, uBox.z) - uBox.z * 0.5 + uFocus.z;

          vec4 mv = modelViewMatrix * vec4(rel, 1.0);
          float dist = max(-mv.z, 0.8);
          gl_PointSize = clamp(aSize * uPixelRatio * (19.0 / dist), 1.5, 25.0);
          vAlpha = smoothstep(0.65, 2.3, dist) * smoothstep(0.0, 1.4, rel.y) * smoothstep(uBox.y, uBox.y - 2.0, rel.y);
          vSpin = uTime * 0.8 + aPhase;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform float uOpacity;
        varying float vAlpha;
        varying float vSpin;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float c = cos(vSpin);
          float s = sin(vSpin);
          vec2 rUv = vec2(uv.x * c - uv.y * s, uv.x * s + uv.y * c) + 0.5;
          vec4 tex = texture2D(uMap, rUv);
          float a = tex.a * vAlpha * uOpacity;
          if (a < 0.01) discard;
          gl_FragColor = vec4(vec3(0.92, 0.96, 1.0), a);
        }
      `,
    });

    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    group.add(points);
    return uniforms;
  }

  // Layer 1: Foreground rotating dendritic crystals
  const nearUniforms = buildLayer(
    isMobile ? 450 : 960,
    [28, 16, 28],
    [4.4, 8.8],
    1.12,
    0.84
  );

  // Layer 2: Far atmospheric fine snow veil
  const farUniforms = buildLayer(
    isMobile ? 560 : 1350,
    [52, 22, 52],
    [2.3, 5.0],
    0.7,
    0.5
  );

  // Layer 3: Low-Lying Drifting Arctic Ground Mist Separating Courtyard from Distant Pine Ridge!
  interface MistBank {
    sprite: THREE.Sprite;
    baseAngle: number;
    dist: number;
    baseY: number;
    speed: number;
    scaleX: number;
    scaleY: number;
  }
  const mistBanks: MistBank[] = [];
  const mistCount = isMobile ? 10 : 18;
  for (let i = 0; i < mistCount; i++) {
    const angle = (i / mistCount) * Math.PI * 2 + 0.2;
    const dist = 13.5 + (i % 3) * 4.5;
    const gx = Math.cos(angle) * dist;
    const gz = Math.sin(angle) * dist;
    const gy = getGroundHeight(gx, gz) + 1.1 + (i % 2) * 0.55;

    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: pbr.mistCloudTex,
        color: new THREE.Color('#7ca3d4'),
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
      })
    );
    const sx = 9.5 + (i % 4) * 2.4;
    const sy = 2.6 + (i % 3) * 0.7;
    sp.scale.set(sx, sy, 1);
    sp.position.set(gx, gy, gz);
    group.add(sp);

    mistBanks.push({
      sprite: sp,
      baseAngle: angle,
      dist,
      baseY: gy,
      speed: 0.018 + (i % 3) * 0.007,
      scaleX: sx,
      scaleY: sy,
    });
  }

  function update(elapsed: number, focusPos: THREE.Vector3) {
    nearUniforms.uTime.value = elapsed;
    nearUniforms.uFocus.value.copy(focusPos);
    farUniforms.uTime.value = elapsed;
    farUniforms.uFocus.value.copy(focusPos);

    for (let i = 0; i < mistBanks.length; i++) {
      const m = mistBanks[i];
      const ang = m.baseAngle + Math.sin(elapsed * 0.12 + i) * 0.14 + elapsed * m.speed * 0.25;
      m.sprite.position.x = Math.cos(ang) * m.dist;
      m.sprite.position.z = Math.sin(ang) * m.dist;
      m.sprite.position.y = m.baseY + Math.sin(elapsed * 0.35 + i * 1.4) * 0.18;
      (m.sprite.material as THREE.SpriteMaterial).opacity =
        0.11 + 0.05 * Math.sin(elapsed * 0.4 + i * 2.1);
    }
  }

  return { group, update };
}
