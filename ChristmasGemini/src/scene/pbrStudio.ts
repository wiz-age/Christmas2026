import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Normalizes mixed indexed / non-indexed primitives (e.g. BoxGeometry + DodecahedronGeometry)
 * to uniform non-indexed { position, normal, uv } attributes before merging.
 */
export function safeMergeGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = geos.map((g) => {
    const nonIdx = g.index ? g.toNonIndexed() : g.clone();
    if (!nonIdx.attributes.normal) {
      nonIdx.computeVertexNormals();
    }
    if (!nonIdx.attributes.uv) {
      const count = nonIdx.attributes.position.count;
      nonIdx.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    for (const key of Object.keys(nonIdx.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        nonIdx.deleteAttribute(key);
      }
    }
    return nonIdx;
  });
  const merged = mergeGeometries(normalized, false);
  if (!merged) {
    throw new Error('safeMergeGeometries failed');
  }
  return merged;
}

function hash2(x: number, y: number, seed = 1337): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

/**
 * Tileable 2D value noise on integer period `period`.
 */
export function tileableNoise(u: number, v: number, period: number, seed = 1337): number {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const x0 = ((ix % period) + period) % period;
  const y0 = ((iy % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;

  const n00 = hash2(x0, y0, seed);
  const n10 = hash2(x1, y0, seed);
  const n01 = hash2(x0, y1, seed);
  const n11 = hash2(x1, y1, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

export function tileableFbm(
  u: number,
  v: number,
  basePeriod: number,
  octaves = 4,
  seed = 1337
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let period = basePeriod;
  for (let i = 0; i < octaves; i++) {
    sum += amp * tileableNoise(u, v, period, seed + i * 97);
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return sum / norm;
}

/**
 * Converts a scalar height callback [0..1] into a seamless tangent-space normal DataTexture.
 */
export function createProceduralNormalMap(
  size: number,
  strength: number,
  heightFn: (u: number, v: number) => number,
  repeatX = 1,
  repeatY = 1
): THREE.DataTexture {
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      heights[y * size + x] = heightFn(u, v);
    }
  }

  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const dX = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dY = (heights[yp * size + x] - heights[ym * size + x]) * strength;

      let nx = -dX;
      let ny = -dY;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export interface PBRMaterialLibrary {
  envMap: THREE.Texture;
  snowNormalMap: THREE.DataTexture;
  woodAlbedoMap: THREE.CanvasTexture;
  woodNormalMap: THREE.DataTexture;
  stoneAlbedoMap: THREE.CanvasTexture;
  stoneNormalMap: THREE.DataTexture;
  knitNormalMap: THREE.DataTexture;
  warmGlowTex: THREE.CanvasTexture;
  mistCloudTex: THREE.CanvasTexture;
}

/**
 * Bakes a custom procedural HDR-like PMREM environment map capturing
 * the emerald-violet Arctic Aurora sky + warm 2700K village lights + cool snow bounce.
 */
function bakeArcticPMREM(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const probeScene = new THREE.Scene();

  // Sky & ground hemisphere dome
  const domeGeo = new THREE.SphereGeometry(20, 32, 24);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      void main() {
        float y = vDir.y;
        // Upper sky: deep midnight blue + bright emerald-violet Aurora arc
        vec3 zenith = vec3(0.03, 0.08, 0.18);
        vec3 horizon = vec3(0.14, 0.28, 0.48);
        vec3 groundBounce = vec3(0.16, 0.24, 0.38);

        vec3 col = y >= 0.0
          ? mix(horizon, zenith, pow(y, 0.6))
          : mix(horizon * 0.75, groundBounce, clamp(-y * 2.0, 0.0, 1.0));

        // Emerald Aurora reflection band in northern hemisphere
        float auroraBand = exp(-pow((y - 0.36) / 0.18, 2.0)) * smoothstep(0.3, -0.8, vDir.z);
        col += vec3(0.18, 0.85, 0.58) * auroraBand * 0.9;

        // Violet upper corona
        float violetBand = exp(-pow((y - 0.58) / 0.22, 2.0)) * smoothstep(0.2, -0.9, vDir.z);
        col += vec3(0.45, 0.22, 0.82) * violetBand * 0.5;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  probeScene.add(new THREE.Mesh(domeGeo, domeMat));

  // Emissive warm light cards simulating cabin windows, Christmas tree, and fireplace bounce in reflections
  const warmSources: { pos: [number, number, number]; color: string; r: number }[] = [
    { pos: [-8, 3, -5], color: '#ffb454', r: 2.2 },
    { pos: [0, 4.5, -4], color: '#ffd97d', r: 2.6 },
    { pos: [8, 1.8, -1], color: '#ff7728', r: 2.0 },
    { pos: [-5, 4, 6], color: '#ffc870', r: 1.3 },
    { pos: [6, 4, 6], color: '#ffc870', r: 1.3 },
  ];
  for (const s of warmSources) {
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(s.r, 12, 12),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(s.color).multiplyScalar(2.4) })
    );
    orb.position.set(...s.pos);
    probeScene.add(orb);
  }

  const rt = pmrem.fromScene(probeScene, 0.03);
  pmrem.dispose();
  domeGeo.dispose();
  domeMat.dispose();
  return rt.texture;
}

function createTimberAlbedo(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#5a361e';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle realistic walnut-spruce fibrous wood grain (no harsh zebra stripes)
  const img = ctx.getImageData(0, 0, 512, 512);
  const d = img.data;
  for (let y = 0; y < 512; y++) {
    const v = y / 512;
    for (let x = 0; x < 512; x++) {
      const u = x / 512;
      const warp = tileableFbm(u, v, 5, 3, 21) * 0.06;
      const ring = Math.sin((v * 38 + warp * 14) * Math.PI * 2) * 0.5 + 0.5;
      const fiber = tileableFbm(u * 0.6, v * 6, 18, 3, 77);
      const fine = tileableNoise(u * 3, v * 2, 48, 131);
      const tone = 0.80 + ring * 0.075 + (fiber - 0.5) * 0.16 + (fine - 0.5) * 0.07;

      const idx = (y * 512 + x) * 4;
      d[idx] = Math.min(255, Math.round(102 * tone));
      d[idx + 1] = Math.min(255, Math.round(62 * tone));
      d[idx + 2] = Math.min(255, Math.round(36 * tone));
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStoneAlbedo(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(256, 256);
  const d = img.data;
  for (let y = 0; y < 256; y++) {
    const v = y / 256;
    for (let x = 0; x < 256; x++) {
      const u = x / 256;
      const f = tileableFbm(u, v, 6, 4, 303);
      const speck = tileableNoise(u, v, 48, 909);
      const lum = 76 + f * 62 + (speck - 0.5) * 26;
      const idx = (y * 256 + x) * 4;
      d[idx] = Math.round(lum * 0.96);
      d[idx + 1] = Math.round(lum * 1.0);
      d[idx + 2] = Math.round(lum * 1.1);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGlowTexture(
  coreRgba = 'rgba(255, 244, 206, 1.0)',
  midRgba = 'rgba(255, 184, 82, 0.36)',
  edgeRgba = 'rgba(255, 130, 36, 0.0)'
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0.0, coreRgba);
  g.addColorStop(0.28, midRgba);
  g.addColorStop(1.0, edgeRgba);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMistCloudTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(256, 128);
  const d = img.data;
  for (let y = 0; y < 128; y++) {
    const ny = (y / 128) * 2 - 1;
    for (let x = 0; x < 256; x++) {
      const nx = (x / 256) * 2 - 1;
      const radial = Math.max(0, 1 - Math.hypot(nx * 0.95, ny * 1.15));
      const n = tileableFbm(x / 256, y / 128, 4, 4, 515);
      const alpha = Math.pow(radial, 1.55) * THREE.MathUtils.smoothstep(n, 0.25, 0.82);
      const idx = (y * 256 + x) * 4;
      d[idx] = 205;
      d[idx + 1] = 226;
      d[idx + 2] = 252;
      d[idx + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(c);
}

export function createPBRMaterialLibrary(renderer: THREE.WebGLRenderer): PBRMaterialLibrary {
  const envMap = bakeArcticPMREM(renderer);

  // Wind-carved sastrugi snow ripples + powder micro-grain normal map
  const snowNormalMap = createProceduralNormalMap(
    256,
    2.6,
    (u, v) => {
      // Directional wind ripples + soft powder mounds + crystalline micro-facets
      const ripple = tileableFbm(u * 1.0 + v * 0.35, v * 2.5, 6, 3, 101) * 0.65;
      const drift = tileableFbm(u, v, 3, 3, 202) * 0.25;
      const crystal = tileableNoise(u, v, 64, 404) * 0.1;
      return ripple + drift + crystal;
    },
    14,
    14
  );

  const woodNormalMap = createProceduralNormalMap(
    256,
    2.1,
    (u, v) => {
      const grain = Math.sin((v * 38 + tileableFbm(u, v, 5, 2, 21) * 1.4) * Math.PI * 2) * 0.22;
      const fibers = tileableFbm(u * 0.5, v * 5, 16, 3, 88) * 0.78;
      return grain + fibers;
    },
    2,
    2
  );

  const stoneNormalMap = createProceduralNormalMap(
    256,
    4.2,
    (u, v) => tileableFbm(u, v, 6, 4, 303),
    2,
    2
  );

  const knitNormalMap = createProceduralNormalMap(
    128,
    3.5,
    (u, v) => {
      const rib = Math.sin(u * 24 * Math.PI * 2) * 0.5 + 0.5;
      const stitch = Math.sin(v * 48 * Math.PI * 2) * 0.3;
      return rib * 0.7 + stitch;
    },
    3,
    1
  );

  return {
    envMap,
    snowNormalMap,
    woodAlbedoMap: createTimberAlbedo(),
    woodNormalMap,
    stoneAlbedoMap: createStoneAlbedo(),
    stoneNormalMap,
    knitNormalMap,
    warmGlowTex: createGlowTexture(),
    mistCloudTex: createMistCloudTexture(),
  };
}
