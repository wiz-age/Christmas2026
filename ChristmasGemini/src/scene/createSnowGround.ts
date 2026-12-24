import * as THREE from 'three';
import { PBRMaterialLibrary, safeMergeGeometries } from './pbrStudio';

/**
 * Deterministic snow terrain height function shared across geometry, props,
 * player locomotion, and footprint placement so everything sits flush on snow.
 */
export function getGroundHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);

  const macroDrift =
    Math.sin(x * 0.21 + 0.4) * Math.cos(z * 0.19 - 0.3) * 0.12 +
    Math.sin(x * 0.48 - z * 0.42 + 1.1) * 0.045 +
    Math.cos(x * 0.85 + z * 0.65) * 0.018;

  const cabinDist = Math.hypot(x + 6.4, z + 4.3);
  const treeDist = Math.hypot(x, z + 2.2);
  const fireDist = Math.hypot(x - 5.7, z + 0.85);
  const tableDist = Math.hypot(x - 6.75, z - 1.45);

  const padFlatten =
    smoothstep(1.6, 4.8, cabinDist) *
    smoothstep(1.1, 3.6, treeDist) *
    smoothstep(1.4, 3.8, fireDist) *
    smoothstep(0.6, 2.0, tableDist);

  const treeSnowbank = Math.exp(-Math.pow((treeDist - 2.05) / 0.85, 2)) * 0.11;
  const cabinSnowbank = Math.exp(-Math.pow((cabinDist - 3.6) / 1.1, 2)) * 0.14;

  let h = macroDrift * padFlatten + treeSnowbank + cabinSnowbank * 0.5;

  if (r > 11.4) {
    const t = smoothstep(11.4, 38.0, r);
    const northGap =
      1.0 - 0.45 * Math.exp(-Math.pow((x + 0.8) / 15.0, 2)) * smoothstep(2.0, -15.0, z);
    const hillNoise =
      (Math.sin(x * 0.11 + 1.2) * 0.5 + 0.5) * 2.2 +
      (Math.cos(z * 0.09 - 0.7) * 0.5 + 0.5) * 1.85 +
      Math.sin(x * 0.22 + z * 0.16) * 0.75;
    h += t * (1.35 + hillNoise) * northGap;
  }

  return h;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Non-linear grid coordinate warp: concentrates 70% of vertices densely inside
 * the [-13m, +13m] walkable courtyard while expanding smoothly out to [-76m, +76m]
 * in ONE SINGLE SEAMLESS MESH (zero boundary seams anywhere!).
 */
function warpGridCoord(norm: number): number {
  // norm in [-1, 1]
  const absN = Math.abs(norm);
  const sign = Math.sign(norm);
  if (absN <= 0.68) {
    return sign * (absN / 0.68) * 13.0;
  }
  const t = (absN - 0.68) / 0.32;
  return sign * (13.0 + Math.pow(t, 1.55) * 63.0);
}

export interface SnowGroundSystem {
  group: THREE.Group;
  stampFootprint: (x: number, z: number, headingRad: number, isLeftFoot: boolean) => void;
  stampDemoTrail: () => void;
  update: (delta: number, elapsed: number) => void;
}

const FOOTPRINT_WORLD_SIZE = 24; // Covers [-12, +12] meters at high pixel density (~1.17 cm/px)
const FOOTPRINT_RES = 2048;

export function createSnowGround(isMobile: boolean, pbr: PBRMaterialLibrary): SnowGroundSystem {
  const group = new THREE.Group();
  group.name = 'SnowGroundGroup';

  const fpCanvas = document.createElement('canvas');
  fpCanvas.width = FOOTPRINT_RES;
  fpCanvas.height = FOOTPRINT_RES;
  const fpCtx = fpCanvas.getContext('2d')!;
  fpCtx.fillStyle = '#ffffff';
  fpCtx.fillRect(0, 0, FOOTPRINT_RES, FOOTPRINT_RES);

  const footprintTexture = new THREE.CanvasTexture(fpCanvas);
  footprintTexture.wrapS = THREE.ClampToEdgeWrapping;
  footprintTexture.wrapT = THREE.ClampToEdgeWrapping;
  footprintTexture.minFilter = THREE.LinearFilter;
  footprintTexture.magFilter = THREE.LinearFilter;
  footprintTexture.needsUpdate = true;

  // Single Unified Seamless Terrain Geometry (152m x 152m, dense in courtyard center!)
  const segs = isMobile ? 160 : 240;
  const terrainGeo = new THREE.PlaneGeometry(2, 2, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const pos = terrainGeo.attributes.position;
  const uvAttr = terrainGeo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i); // [-1..1]
    const nz = pos.getZ(i); // [-1..1]
    const wx = warpGridCoord(nx);
    const wz = warpGridCoord(nz);
    const wy = getGroundHeight(wx, wz);
    pos.setXYZ(i, wx, wy, wz);
    // World-space UV scaled consistently across entire valley so snow normal map never stretches!
    uvAttr.setXY(i, wx * 0.12, wz * 0.12);
  }
  terrainGeo.computeVertexNormals();

  // Tileable normal map with 1x1 repeat since UVs are already in world meters * 0.12
  const worldSnowNormal = pbr.snowNormalMap.clone();
  worldSnowNormal.repeat.set(1, 1);
  worldSnowNormal.needsUpdate = true;

  const snowUniforms = {
    uFootprintMap: { value: footprintTexture },
    uFootprintSize: { value: FOOTPRINT_WORLD_SIZE },
    uTime: { value: 0 },
  };

  const snowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d6e5fa'),
    roughness: 0.74,
    metalness: 0.02,
    normalMap: worldSnowNormal,
    normalScale: new THREE.Vector2(0.58, 0.58),
    envMapIntensity: 0.72,
  });

  snowMat.onBeforeCompile = (shader) => {
    shader.uniforms.uFootprintMap = snowUniforms.uFootprintMap;
    shader.uniforms.uFootprintSize = snowUniforms.uFootprintSize;
    shader.uniforms.uTime = snowUniforms.uTime;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uFootprintMap;
        uniform float uFootprintSize;
        varying vec3 vSnowWorldPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec2 fpUvV = vec2(transformed.x / uFootprintSize + 0.5, 0.5 - transformed.z / uFootprintSize);
        float inBoundsV = smoothstep(0.5, 0.44, max(abs(fpUvV.x - 0.5), abs(fpUvV.y - 0.5)));
        float fpVert = (1.0 - texture2D(uFootprintMap, clamp(fpUvV, 0.002, 0.998)).r) * inBoundsV;
        transformed.y -= fpVert * 0.085;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vSnowWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uFootprintMap;
        uniform float uFootprintSize;
        uniform float uTime;
        varying vec3 vSnowWorldPos;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float sampleFootprint(vec2 worldXZ) {
          // Canvas Y=0 is top (-Z -> uv.y=1 when flipY=true), so world +Z maps to 0.5 - z/size!
          vec2 fUv = vec2(worldXZ.x / uFootprintSize + 0.5, 0.5 - worldXZ.y / uFootprintSize);
          float fade = smoothstep(0.5, 0.44, max(abs(fUv.x - 0.5), abs(fUv.y - 0.5)));
          return (1.0 - texture2D(uFootprintMap, clamp(fUv, 0.001, 0.999)).r) * fade;
        }

        float computeLandmarkAO(vec2 xz) {
          float ao = 1.0;
          vec2 dCabin = abs(xz - vec2(-6.4, -4.3)) - vec2(2.8, 2.4);
          float cabinDist = length(max(dCabin, 0.0)) + min(max(dCabin.x, dCabin.y), 0.0);
          ao *= mix(0.64, 1.0, smoothstep(-0.2, 1.35, cabinDist));
          ao *= mix(0.72, 1.0, smoothstep(0.9, 2.4, length(xz - vec2(0.0, -2.2))));
          ao *= mix(0.62, 1.0, smoothstep(0.85, 1.95, length(xz - vec2(5.7, -0.85))));
          ao *= mix(0.78, 1.0, smoothstep(0.1, 0.7, length(xz - vec2(2.15, 1.35))));
          ao *= mix(0.72, 1.0, smoothstep(0.35, 1.15, length(xz - vec2(-3.45, 3.35))));
          return ao;
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float fpCenter = sampleFootprint(vSnowWorldPos.xz);
        float stepM = 0.024;
        float fpL = sampleFootprint(vSnowWorldPos.xz - vec2(stepM, 0.0));
        float fpR = sampleFootprint(vSnowWorldPos.xz + vec2(stepM, 0.0));
        float fpD = sampleFootprint(vSnowWorldPos.xz - vec2(0.0, stepM));
        float fpU = sampleFootprint(vSnowWorldPos.xz + vec2(0.0, stepM));

        vec2 fpSlope = vec2(fpR - fpL, fpU - fpD);
        float relief = clamp(dot(fpSlope, normalize(vec2(-0.58, -0.81))) * 2.4, -0.55, 0.62);

        // Crisp glacial blue cavity + directional tread lug shadow & sunlit snow rim
        vec3 cavityTint = vec3(0.24, 0.39, 0.68);
        float cavityMask = smoothstep(0.04, 0.68, fpCenter);
        diffuseColor.rgb = mix(diffuseColor.rgb, cavityTint, cavityMask * 0.84);
        diffuseColor.rgb += vec3(0.26, 0.28, 0.32) * max(relief, 0.0);
        diffuseColor.rgb *= (1.0 + min(relief, 0.0) * 0.55);

        // Subtle atmospheric distance snow tint + Contact AO
        float distFromCenter = length(vSnowWorldPos.xz);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.82, 0.95), smoothstep(14.0, 42.0, distFromCenter) * 0.35);
        float contactAO = computeLandmarkAO(vSnowWorldPos.xz);
        diffuseColor.rgb *= mix(vec3(0.54, 0.66, 0.88), vec3(1.0), contactAO);`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float fpSparkleMask = 1.0 - smoothstep(0.04, 0.35, sampleFootprint(vSnowWorldPos.xz));
        vec3 viewDirW = normalize(cameraPosition - vSnowWorldPos);

        float fresnel = pow(1.0 - max(viewDirW.y, 0.0), 3.6);
        totalEmissiveRadiance += vec3(0.04, 0.09, 0.16) * fresnel;

        vec2 cellA = floor(vSnowWorldPos.xz * 28.0);
        vec2 cellB = floor(vSnowWorldPos.xz * 58.0 + 19.7);
        float hA = hash21(cellA);
        float hB = hash21(cellB);
        vec3 facetA = normalize(vec3(hA - 0.5, 1.3, hash21(cellA + 9.1) - 0.5));
        vec3 facetB = normalize(vec3(hB - 0.5, 1.5, hash21(cellB + 3.7) - 0.5));
        float glintA = pow(max(dot(facetA, viewDirW), 0.0), 42.0) * step(0.89, hA);
        float glintB = pow(max(dot(facetB, viewDirW), 0.0), 58.0) * step(0.915, hB);
        float twinkle = 0.68 + 0.32 * sin(uTime * 2.6 + hA * 60.0);
        float distFade = 1.0 - smoothstep(1.2, 19.0, length(cameraPosition - vSnowWorldPos));
        float sparkle = (glintA * 1.25 + glintB * 1.65) * twinkle * distFade * fpSparkleMask;
        totalEmissiveRadiance += vec3(0.88, 0.95, 1.0) * sparkle;`
      );
  };

  const terrainMesh = new THREE.Mesh(terrainGeo, snowMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.name = 'SeamlessSnowTerrain';
  group.add(terrainMesh);

  // Sculpted 3D Pillowy Snowdrift Banks around Architectural Bases
  const driftGeos: THREE.BufferGeometry[] = [];
  const driftSpecs: [number, number, number, number, number, number][] = [
    [-4.3, -1.6, 1.4, 0.3, 0.85, 0.4],
    [-8.6, -2.4, 1.8, 0.4, 1.1, -0.3],
    [-2.1, -2.8, 1.3, 0.26, 0.9, 0.6],
    [1.9, -2.6, 1.25, 0.25, 0.85, -0.5],
    [4.6, -2.2, 1.35, 0.28, 0.8, 0.2],
    [7.3, -0.4, 1.45, 0.32, 0.9, -0.7],
  ];
  for (const [dx, dz, rx, ry, rz, rot] of driftSpecs) {
    const g = new THREE.SphereGeometry(1, 14, 10);
    g.scale(rx, ry, rz);
    g.rotateY(rot);
    g.translate(dx, getGroundHeight(dx, dz) - ry * 0.38, dz);
    driftGeos.push(g);
  }
  const mergedDrifts = new THREE.Mesh(safeMergeGeometries(driftGeos), snowMat);
  mergedDrifts.receiveShadow = true;
  group.add(mergedDrifts);

  let dirty = false;
  let fadeTimer = 0;

  function stampFootprint(x: number, z: number, headingRad: number, isLeftFoot: boolean) {
    const sideOffset = isLeftFoot ? -0.19 : 0.19;
    const fx = x + Math.cos(headingRad) * sideOffset;
    const fz = z - Math.sin(headingRad) * sideOffset;

    const u = fx / FOOTPRINT_WORLD_SIZE + 0.5;
    const v = fz / FOOTPRINT_WORLD_SIZE + 0.5;
    if (u < 0.02 || u > 0.98 || v < 0.02 || v > 0.98) return;

    const px = u * FOOTPRINT_RES;
    const py = v * FOOTPRINT_RES;

    // Crisp winter snow-boot sole (~36cm long x 16cm wide at ~1.17cm/px = ~31x14 px)
    const rx = (0.095 / FOOTPRINT_WORLD_SIZE) * FOOTPRINT_RES;
    const ry = (0.195 / FOOTPRINT_WORLD_SIZE) * FOOTPRINT_RES;

    fpCtx.save();
    fpCtx.translate(px, py);
    fpCtx.rotate(-headingRad + (isLeftFoot ? -0.11 : 0.11));

    // Tight bevel rim around boot wall (minimal blur so tread stays razor-sharp!)
    const wallGrad = fpCtx.createRadialGradient(0, 0, rx * 0.65, 0, 0, ry * 1.15);
    wallGrad.addColorStop(0.0, 'rgba(32, 40, 56, 0.85)');
    wallGrad.addColorStop(0.75, 'rgba(95, 108, 130, 0.45)');
    wallGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
    fpCtx.fillStyle = wallGrad;
    fpCtx.beginPath();
    fpCtx.ellipse(0, 0, rx * 1.12, ry * 1.08, 0, 0, Math.PI * 2);
    fpCtx.fill();

    // Distinct crisp forefoot sole pad (separated from heel arch!)
    fpCtx.fillStyle = 'rgba(8, 12, 22, 0.98)';
    fpCtx.beginPath();
    fpCtx.ellipse(0, -ry * 0.34, rx * 0.88, ry * 0.52, 0, 0, Math.PI * 2);
    fpCtx.fill();

    // Distinct crisp heel block
    fpCtx.beginPath();
    fpCtx.roundRect(-rx * 0.66, ry * 0.24, rx * 1.32, ry * 0.62, rx * 0.38);
    fpCtx.fill();

    // High-contrast raised snow tread lug ridges inside forefoot & heel!
    fpCtx.strokeStyle = 'rgba(175, 188, 212, 0.82)';
    fpCtx.lineWidth = Math.max(1.8, rx * 0.18);
    for (const ty of [-ry * 0.56, -ry * 0.34, -ry * 0.12, ry * 0.46, ry * 0.66]) {
      fpCtx.beginPath();
      fpCtx.moveTo(-rx * 0.62, ty);
      fpCtx.lineTo(rx * 0.62, ty);
      fpCtx.stroke();
    }

    fpCtx.restore();
    dirty = true;
  }

  function stampDemoTrail() {
    const waypoints: [number, number][] = [
      [-0.72, 6.25],
      [-0.62, 5.52],
      [-0.5, 4.78],
      [-0.36, 4.05],
      [-0.2, 3.36],
      [0.06, 2.7],
      [0.46, 2.15],
      [0.98, 1.72],
      [1.52, 1.38],
      [2.12, 1.05],
      [2.82, 0.65],
      [3.52, 0.18],
    ];

    let isLeft = true;
    for (let i = 0; i < waypoints.length - 1; i++) {
      const [x0, z0] = waypoints[i];
      const [x1, z1] = waypoints[i + 1];
      const heading = Math.atan2(x1 - x0, z1 - z0);
      stampFootprint(x0, z0, heading, isLeft);
      isLeft = !isLeft;
    }

    const cabinBranch: [number, number][] = [
      [-0.55, 3.9],
      [-1.18, 3.45],
      [-1.82, 2.95],
      [-2.35, 2.38],
      [-2.75, 1.75],
    ];
    for (let i = 0; i < cabinBranch.length - 1; i++) {
      const [x0, z0] = cabinBranch[i];
      const [x1, z1] = cabinBranch[i + 1];
      const heading = Math.atan2(x1 - x0, z1 - z0);
      stampFootprint(x0, z0, heading, isLeft);
      isLeft = !isLeft;
    }
  }

  function update(delta: number, elapsed: number) {
    snowUniforms.uTime.value = elapsed;

    fadeTimer += delta;
    if (fadeTimer > 1.5) {
      fadeTimer = 0;
      fpCtx.fillStyle = 'rgba(255, 255, 255, 0.007)';
      fpCtx.fillRect(0, 0, FOOTPRINT_RES, FOOTPRINT_RES);
      dirty = true;
    }

    if (dirty) {
      footprintTexture.needsUpdate = true;
      dirty = false;
    }
  }

  return { group, stampFootprint, stampDemoTrail, update };
}
