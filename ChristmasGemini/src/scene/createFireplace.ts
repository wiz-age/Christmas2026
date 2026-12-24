import * as THREE from 'three';
import { LANDMARKS } from '../config/sceneConfig';
import { getGroundHeight } from './createSnowGround';
import { PBRMaterialLibrary, safeMergeGeometries } from './pbrStudio';

export interface FireplaceSystem {
  group: THREE.Group;
  update: (elapsed: number, delta: number) => void;
}

export function createFireplace(isMobile: boolean, pbr: PBRMaterialLibrary): FireplaceSystem {
  const group = new THREE.Group();
  group.name = 'OutdoorFireplace';

  const pos = LANDMARKS.fireplace;
  const baseY = getGroundHeight(pos.x, pos.z);
  group.position.set(pos.x, baseY - 0.03, pos.z);

  const stoneMat = new THREE.MeshStandardMaterial({
    map: pbr.stoneAlbedoMap,
    normalMap: pbr.stoneNormalMap,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughness: 0.9,
    envMapIntensity: 0.5,
  });

  const snowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#dce9fc'),
    normalMap: pbr.snowNormalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.75,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    map: pbr.woodAlbedoMap,
    normalMap: pbr.woodNormalMap,
    roughness: 0.84,
  });

  const throwMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#8f1d2c'),
    normalMap: pbr.knitNormalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.92,
  });

  // 1. Merged 54-Stone Sculpted Granite Firepit Hearth (1 single draw call!)
  const stoneGeos: THREE.BufferGeometry[] = [];
  const snowGeos: THREE.BufferGeometry[] = [];
  const stoneProto = new THREE.DodecahedronGeometry(0.24, 1);

  for (let tier = 0; tier < 3; tier++) {
    const ringCount = tier === 2 ? 12 : 20;
    for (let i = 0; i < ringCount; i++) {
      // Third tier forms a low crescent wind-break on the rear arc only
      const angle =
        tier === 2
          ? -Math.PI * 0.78 + (i / (ringCount - 1)) * Math.PI * 0.76
          : (i / ringCount) * Math.PI * 2 + tier * 0.16;
      const r = 0.98 + Math.sin(i * 3.7 + tier) * 0.045;

      const g = stoneProto.clone();
      // Subtle vertex perturbation for authentic hand-laid river rock variety
      g.scale(1.22 + (i % 3) * 0.09, 0.66 + ((i + tier) % 2) * 0.12, 0.98);
      g.rotateX((i % 4) * 0.18);
      g.rotateY(angle);
      g.translate(Math.cos(angle) * r, 0.15 + tier * 0.22, Math.sin(angle) * r);
      stoneGeos.push(g);

      // Outer snow flecks on upper rim stones
      if (tier >= 1 && i % 2 === 0) {
        const sg = new THREE.SphereGeometry(0.16, 8, 6);
        sg.scale(1.2, 0.32, 0.9);
        sg.rotateY(angle);
        sg.translate(Math.cos(angle) * (r + 0.08), 0.26 + tier * 0.22, Math.sin(angle) * (r + 0.08));
        snowGeos.push(sg);
      }
    }
  }

  const mergedStones = new THREE.Mesh(safeMergeGeometries(stoneGeos), stoneMat);
  mergedStones.castShadow = true;
  mergedStones.receiveShadow = true;
  group.add(mergedStones);

  // 2. Rustic Timber Hearth Pergola Arch Behind the Firepit (Anchors overhead string lights!)
  const timberGeos: THREE.BufferGeometry[] = [];
  const archAngle = -Math.PI * 0.4;
  const archDist = 2.65;
  const archSpan = 2.6;

  // Compute two timber post positions behind firepit (North-East arc, clear of camera views)
  const dirX = Math.cos(archAngle);
  const dirZ = Math.sin(archAngle);
  const perpX = -dirZ;
  const perpZ = dirX;

  for (const side of [-1, 1]) {
    const px = dirX * archDist + perpX * (side * archSpan * 0.5);
    const pz = dirZ * archDist + perpZ * (side * archSpan * 0.5);
    const post = new THREE.CylinderGeometry(0.1, 0.12, 3.45, 9);
    post.translate(px, 1.72, pz);
    timberGeos.push(post);

    // Angled knee brace
    const brace = new THREE.BoxGeometry(0.1, 0.72, 0.1);
    brace.rotateZ(side * 0.72);
    brace.rotateY(-archAngle + Math.PI / 2);
    brace.translate(
      dirX * archDist + perpX * (side * (archSpan * 0.5 - 0.26)),
      2.98,
      dirZ * archDist + perpZ * (side * (archSpan * 0.5 - 0.26))
    );
    timberGeos.push(brace);
  }

  // Cross header beam + snow cap
  const beam = new THREE.BoxGeometry(archSpan + 0.65, 0.16, 0.18);
  beam.rotateY(-archAngle + Math.PI / 2);
  beam.translate(dirX * archDist, 3.42, dirZ * archDist);
  timberGeos.push(beam);

  const beamSnow = new THREE.BoxGeometry(archSpan + 0.68, 0.09, 0.2);
  beamSnow.rotateY(-archAngle + Math.PI / 2);
  beamSnow.translate(dirX * archDist, 3.54, dirZ * archDist);
  snowGeos.push(beamSnow);

  // 3. Two Curved Timber Benches with Cozy Knit Wool Throws
  const throwGeos: THREE.BufferGeometry[] = [];
  function addBench(angle: number, dist: number) {
    const bx = Math.cos(angle) * dist;
    const bz = Math.sin(angle) * dist;
    const rotY = Math.atan2(-bx, -bz);

    const seat = new THREE.BoxGeometry(1.78, 0.12, 0.46);
    seat.translate(0, 0.45, 0);
    seat.rotateY(rotY);
    seat.translate(bx, 0, bz);
    timberGeos.push(seat);

    for (const lx of [-0.65, 0.65]) {
      const leg = new THREE.CylinderGeometry(0.1, 0.11, 0.44, 8);
      leg.translate(lx, 0.22, 0);
      leg.rotateY(rotY);
      leg.translate(bx, 0, bz);
      timberGeos.push(leg);
    }

    // Folded cozy red wool blanket draped over bench center
    const blanket = new THREE.BoxGeometry(0.68, 0.15, 0.5);
    blanket.translate(0.18, 0.46, 0);
    blanket.rotateY(rotY);
    blanket.translate(bx, 0, bz);
    throwGeos.push(blanket);

    const snowStrip = new THREE.BoxGeometry(0.75, 0.045, 0.14);
    snowStrip.translate(-0.45, 0.53, -0.14);
    snowStrip.rotateY(rotY);
    snowStrip.translate(bx, 0, bz);
    snowGeos.push(snowStrip);
  }
  addBench(-Math.PI * 0.26, 2.22);
  addBench(Math.PI * 0.15, 2.3);

  const mergedTimber = new THREE.Mesh(safeMergeGeometries(timberGeos), woodMat);
  mergedTimber.castShadow = true;
  mergedTimber.receiveShadow = true;
  group.add(mergedTimber);

  const mergedSnow = new THREE.Mesh(safeMergeGeometries(snowGeos), snowMat);
  mergedSnow.receiveShadow = true;
  group.add(mergedSnow);

  const mergedThrows = new THREE.Mesh(safeMergeGeometries(throwGeos), throwMat);
  mergedThrows.castShadow = true;
  group.add(mergedThrows);

  // 4. Glowing Coal-Crack Ember Bed & Stacked Charred Logs
  const emberBed = new THREE.Mesh(
    new THREE.CylinderGeometry(0.78, 0.86, 0.15, 18),
    new THREE.MeshStandardMaterial({
      color: '#220d08',
      emissive: new THREE.Color('#ee440e'),
      emissiveIntensity: 1.25,
      roughness: 0.95,
    })
  );
  emberBed.position.y = 0.12;
  group.add(emberBed);

  const logGeos: THREE.BufferGeometry[] = [];
  const logProto = new THREE.CylinderGeometry(0.088, 0.105, 1.15, 8);
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2 + 0.2;
    const g = logProto.clone();
    g.rotateZ(Math.PI / 2 - 0.46);
    g.rotateY(angle);
    g.translate(Math.cos(angle) * 0.21, 0.33, Math.sin(angle) * 0.21);
    logGeos.push(g);
  }
  const charredLogs = new THREE.Mesh(
    safeMergeGeometries(logGeos),
    new THREE.MeshStandardMaterial({
      color: '#26150c',
      normalMap: pbr.woodNormalMap,
      emissive: '#751c06',
      emissiveIntensity: 0.58,
      roughness: 0.92,
    })
  );
  group.add(charredLogs);

  // 5. Turbulent Multi-Tongue GLSL Campfire Shader + Soft Warm Aura Sprite
  const flameUniforms = {
    uTime: { value: 0 },
  };

  const flameMat = new THREE.ShaderMaterial({
    uniforms: flameUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float sway = sin(uTime * 5.6 + p.y * 4.8 + p.x * 2.4) * 0.14 * uv.y;
        p.x += sway;
        p.z += cos(uTime * 4.4 + p.y * 4.1) * 0.09 * uv.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.1;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 centered = vec2((vUv.x - 0.5) * 2.0, vUv.y);
        float n1 = fbm(vec2(vUv.x * 5.6, vUv.y * 4.0 - uTime * 3.1));
        float n2 = fbm(vec2(vUv.x * 11.0 + 3.1, vUv.y * 5.8 - uTime * 4.5));
        float tongues = n1 * 0.68 + n2 * 0.32;

        float taper = mix(0.82, 0.05, pow(vUv.y, 1.22));
        float dist = abs(centered.x) / max(taper, 0.04);
        float flameMask = 1.0 - smoothstep(0.16, 0.95, dist + (0.62 - tongues) * 0.98);
        flameMask *= smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.40, vUv.y + (0.45 - tongues) * 0.45);

        vec3 core = vec3(1.0, 0.86, 0.40);
        vec3 mid = vec3(0.98, 0.42, 0.06);
        vec3 tip = vec3(0.78, 0.11, 0.02);

        float coreFactor = smoothstep(0.30, 0.04, dist) * (1.0 - smoothstep(0.08, 0.52, vUv.y));
        vec3 col = mix(mid, tip, smoothstep(0.34, 0.88, vUv.y));
        col = mix(col, core, coreFactor * 0.85);

        float alpha = clamp(flameMask * 0.90, 0.0, 0.92);
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(col * 0.70, alpha);
      }
    `,
  });

  const flameGeo = new THREE.PlaneGeometry(1.02, 1.34, 10, 14);
  flameGeo.translate(0, 0.67, 0);
  const flamePlanes: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const g = flameGeo.clone();
    g.rotateY((i * Math.PI) / 4 + 0.12);
    g.translate(0, 0.24, 0);
    flamePlanes.push(g);
  }
  group.add(new THREE.Mesh(safeMergeGeometries(flamePlanes), flameMat));

  // Soft Volumetric Hearth Glow Halo
  const fireHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: pbr.warmGlowTex,
      color: new THREE.Color('#ff7b29'),
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    })
  );
  fireHalo.position.set(0, 0.75, 0);
  fireHalo.scale.set(2.8, 2.4, 1);
  group.add(fireHalo);

  // 6. Rising Glowing Sparks
  const sparkCount = isMobile ? 32 : 56;
  const sparkPos = new Float32Array(sparkCount * 3);
  interface SparkState {
    age: number;
    life: number;
    angle: number;
    radius: number;
    speedY: number;
  }
  const sparks: SparkState[] = [];
  for (let i = 0; i < sparkCount; i++) {
    sparks.push({
      age: Math.random() * 2.8,
      life: 1.6 + Math.random() * 1.9,
      angle: Math.random() * Math.PI * 2,
      radius: 0.08 + Math.random() * 0.4,
      speedY: 0.82 + Math.random() * 0.9,
    });
  }

  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparkMat = new THREE.PointsMaterial({
    map: pbr.warmGlowTex,
    color: new THREE.Color('#ff9d3b'),
    size: 0.16,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  group.add(new THREE.Points(sparkGeo, sparkMat));

  // 7. Warm Flickering Firelight (No cubemap shadow pass -> eliminates sharp under-signboard light rectangle & saves 6 full scene passes!)
  const fireLight = new THREE.PointLight('#ff6d1f', 16.5, 16.5, 1.55);
  fireLight.position.set(0, 1.08, 0);
  group.add(fireLight);

  function update(elapsed: number, delta: number) {
    flameUniforms.uTime.value = elapsed;

    const flicker =
      1.0 +
      Math.sin(elapsed * 8.4) * 0.08 +
      Math.sin(elapsed * 14.9 + 1.2) * 0.05 +
      Math.cos(elapsed * 21.3) * 0.03;
    fireLight.intensity = 16.5 * flicker;
    fireLight.position.x = Math.sin(elapsed * 6.2) * 0.045;
    fireLight.position.z = Math.cos(elapsed * 5.4) * 0.045;
    fireHalo.scale.set(2.8 * flicker, 2.4 * flicker, 1);
    (emberBed.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.2 * flicker;

    const posArr = sparkGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < sparks.length; i++) {
      const s = sparks[i];
      s.age += delta;
      if (s.age >= s.life) {
        s.age = 0;
        s.angle = Math.random() * Math.PI * 2;
        s.radius = 0.08 + Math.random() * 0.38;
      }
      const t = s.age / s.life;
      const swirl = s.angle + t * 3.1;
      const r = s.radius * (1 + t * 0.9);
      posArr.setXYZ(
        i,
        Math.cos(swirl) * r + t * 0.2,
        0.38 + s.age * s.speedY,
        Math.sin(swirl) * r - t * 0.12
      );
    }
    posArr.needsUpdate = true;
  }

  return { group, update };
}
