import * as THREE from 'three';
import { LANDMARKS } from '../config/sceneConfig';
import { getGroundHeight } from './createSnowGround';
import { PBRMaterialLibrary, safeMergeGeometries } from './pbrStudio';

export interface ChristmasTreeSystem {
  group: THREE.Group;
  update: (elapsed: number) => void;
}

/**
 * Generates a high-detail alpha-tested evergreen spruce bough texture with
 * hundreds of fine radiating pine needles so instanced boughs look genuinely botanical.
 */
  // Exported so background forest pines can share the exact same botanical spruce needle texture!
export function createPineBoughTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  // Central woody shoot stem
  ctx.strokeStyle = '#3d2817';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(128, 248);
  ctx.lineTo(128, 22);
  ctx.stroke();

  // Draw dense radiating spruce needles along main stem and two lateral side-shoots
  const drawShootNeedles = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    needleLen: number,
    count: number
  ) => {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const shootAngle = Math.atan2(dy, dx);

    for (let i = 0; i < count; i++) {
      const t = i / count;
      const bx = x0 + dx * t;
      const by = y0 + dy * t;
      const taper = 1.0 - t * 0.45;

      for (const side of [-1, 1]) {
        const spread = side * (0.55 + ((i * 17) % 7) * 0.055);
        const angle = shootAngle + spread;
        const len = needleLen * taper * (0.82 + ((i * 13) % 5) * 0.08);

        const greenShade = 42 + ((i * 23 + (side > 0 ? 11 : 0)) % 34);
        ctx.strokeStyle = `rgb(${16 + (greenShade >> 2)}, ${greenShade + 22}, ${24 + (greenShade >> 1)})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(angle) * len, by + Math.sin(angle) * len);
        ctx.stroke();

        // Subtle lighter needle tip highlight
        ctx.strokeStyle = `rgba(82, 138, 96, 0.55)`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(bx + Math.cos(angle) * len * 0.55, by + Math.sin(angle) * len * 0.55);
        ctx.lineTo(bx + Math.cos(angle) * len, by + Math.sin(angle) * len);
        ctx.stroke();
      }
    }
  };

  // Lateral sub-shoots
  ctx.strokeStyle = '#3b2616';
  ctx.lineWidth = 3;
  const subShoots: [number, number, number, number, number][] = [
    [128, 210, 58, 128, 28],
    [128, 210, 198, 128, 28],
    [128, 155, 66, 74, 24],
    [128, 155, 190, 74, 24],
    [128, 102, 84, 38, 20],
    [128, 102, 172, 38, 20],
  ];
  for (const [x0, y0, x1, y1, nLen] of subShoots) {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    drawShootNeedles(x0, y0, x1, y1, nLen, 26);
  }
  drawShootNeedles(128, 244, 128, 18, 34, 48);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a 3D multi-plane crossed pine bough prototype so every branch has full
 * volumetric thickness from all viewing angles (side, below, and above).
 */
function createPineBoughGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Horizontal frond fan (slightly arched downward like snow-weighted spruce)
  const mainCard = new THREE.PlaneGeometry(0.76, 1.05, 2, 3);
  const pos = mainCard.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i); // [-0.525..+0.525]
    const x = pos.getX(i);
    const t = (y + 0.525) / 1.05; // 0 at base, 1 at tip
    // Arch upward slightly near stem then droop at tip, plus V-cup cross section
    const archZ = Math.sin(t * Math.PI) * 0.08 - t * t * 0.14 + Math.abs(x) * 0.12;
    pos.setZ(i, archZ);
  }
  mainCard.rotateX(-Math.PI / 2); // Extends along +Z from origin (0,0,0 -> 0,0,1.05)
  mainCard.translate(0, 0, 0.52);
  mainCard.computeVertexNormals();
  parts.push(mainCard);

  // Two angled V-wing cards (+/- 38 deg roll) giving true 3D bushy volume
  for (const roll of [-0.66, 0.66]) {
    const wing = mainCard.clone();
    wing.scale(0.82, 0.85, 0.94);
    wing.rotateZ(roll);
    parts.push(wing);
  }

  return safeMergeGeometries(parts);
}

function createWrappingTexture(bg: string, stripe: string, pattern: 'plaid' | 'dots' | 'stripes'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 128, 128);

  ctx.fillStyle = stripe;
  ctx.strokeStyle = stripe;
  if (pattern === 'plaid') {
    ctx.globalAlpha = 0.28;
    for (let i = 0; i < 128; i += 32) {
      ctx.fillRect(i, 0, 10, 128);
      ctx.fillRect(0, i, 128, 10);
    }
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 2;
    for (let i = 16; i < 128; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 128);
      ctx.moveTo(0, i);
      ctx.lineTo(128, i);
      ctx.stroke();
    }
  } else if (pattern === 'dots') {
    ctx.globalAlpha = 0.55;
    for (let y = 16; y < 128; y += 32) {
      for (let x = 16; x < 128; x += 32) {
        ctx.beginPath();
        ctx.arc(x + ((y / 32) % 2) * 12, y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    ctx.globalAlpha = 0.32;
    ctx.lineWidth = 8;
    for (let i = -128; i < 256; i += 24) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 128, 128);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createChristmasTree(isMobile: boolean, pbr: PBRMaterialLibrary): ChristmasTreeSystem {
  const group = new THREE.Group();
  group.name = 'HeroChristmasTree';

  const basePos = LANDMARKS.tree;
  const baseY = getGroundHeight(basePos.x, basePos.z);
  group.position.set(basePos.x, baseY - 0.04, basePos.z);

  // 1. Textured Bark Trunk Extending Full Height Inside Foliage
  const trunkMat = new THREE.MeshStandardMaterial({
    map: pbr.woodAlbedoMap,
    normalMap: pbr.woodNormalMap,
    roughness: 0.92,
  });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.34, 6.3, 10), trunkMat);
  trunk.position.y = 3.15;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  // Soft inner dark-needle core cone so deep interior holds rich shadow density
  const innerCoreMat = new THREE.MeshStandardMaterial({
    color: '#0b2418',
    roughness: 0.96,
  });
  const innerCore = new THREE.Mesh(new THREE.ConeGeometry(1.45, 5.4, 12), innerCoreMat);
  innerCore.position.y = 3.45;
  innerCore.castShadow = true;
  group.add(innerCore);

  // 2. Botanical 1,050+ Instanced 3D Spruce Boughs + 380 Pillowy Branch-Tip Snow Tufts!
  const boughTex = createPineBoughTexture();
  const boughGeo = createPineBoughGeometry();
  const boughMat = new THREE.MeshStandardMaterial({
    map: boughTex,
    alphaTest: 0.32,
    side: THREE.DoubleSide,
    roughness: 0.84,
    metalness: 0.02,
    envMapIntensity: 0.55,
  });

  // Pillowy organic snow tuft resting on outer upper boughs
  const snowTuftGeo = new THREE.SphereGeometry(0.24, 10, 8);
  snowTuftGeo.scale(1.15, 0.38, 1.45);
  const snowTuftMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#dce9fc'),
    normalMap: pbr.snowNormalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.76,
    envMapIntensity: 0.7,
  });

  const boughTransforms: THREE.Matrix4[] = [];
  const snowTransforms: THREE.Matrix4[] = [];
  const branchTips: THREE.Vector3[] = [];

  const dummy = new THREE.Object3D();
  const whorls = isMobile ? 22 : 28;
  let seed = 777;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let w = 0; w < whorls; w++) {
    const t = w / (whorls - 1); // 0 bottom -> 1 top
    const y = 0.85 + t * 5.55;
    // Classic Norway spruce profile: wide lush skirt tapering gracefully to spire
    const maxRadius = 2.42 * Math.pow(1 - t * 0.91, 0.92);
    const branchesInWhorl = Math.max(6, Math.round((isMobile ? 22 : 30) * (1 - t * 0.76)));

    for (let b = 0; b < branchesInWhorl; b++) {
      const azimuth = (b / branchesInWhorl) * Math.PI * 2 + w * 0.618 * Math.PI + (rand() - 0.5) * 0.18;
      const reach = maxRadius * (0.84 + rand() * 0.24);
      const droopPitch = 0.26 + (1 - t) * 0.22 + (rand() - 0.5) * 0.08;

      // Inner/mid bough fill + outer tip bough
      const layers = reach > 1.15 ? [0.46, 0.82] : [0.68];
      for (let li = 0; li < layers.length; li++) {
        const radialOffset = reach * layers[li] * 0.45;
        const bScale = (0.58 + reach * 0.36) * (li === layers.length - 1 ? 1.0 : 0.85);

        dummy.position.set(
          Math.cos(azimuth) * radialOffset,
          y - radialOffset * 0.18,
          Math.sin(azimuth) * radialOffset
        );
        dummy.rotation.set(0, 0, 0);
        // Face outward along azimuth, then pitch downward naturally
        dummy.rotation.y = Math.atan2(Math.cos(azimuth), Math.sin(azimuth));
        dummy.rotateX(droopPitch);
        dummy.rotateZ((rand() - 0.5) * 0.25);
        dummy.scale.set(bScale * (0.9 + rand() * 0.25), bScale, bScale * (0.85 + rand() * 0.3));
        dummy.updateMatrix();
        boughTransforms.push(dummy.matrix.clone());

        // Record outer branch tip & add natural snow pillow on ~42% of outer boughs
        if (li === layers.length - 1) {
          const tipDist = radialOffset + bScale * 0.82;
          const tipY = y - tipDist * Math.sin(droopPitch) * 0.68;
          const tip = new THREE.Vector3(
            Math.cos(azimuth) * tipDist,
            tipY,
            Math.sin(azimuth) * tipDist
          );
          branchTips.push(tip);

          if (rand() < 0.46) {
            dummy.position.set(
              Math.cos(azimuth) * (tipDist * 0.78),
              tipY + 0.06,
              Math.sin(azimuth) * (tipDist * 0.78)
            );
            dummy.rotation.set(0, Math.atan2(Math.cos(azimuth), Math.sin(azimuth)), 0);
            dummy.rotateX(droopPitch * 0.85);
            const sScale = bScale * (0.52 + rand() * 0.28);
            dummy.scale.set(sScale, sScale * 0.85, sScale);
            dummy.updateMatrix();
            snowTransforms.push(dummy.matrix.clone());
          }
        }
      }
    }
  }

  const boughInstanced = new THREE.InstancedMesh(boughGeo, boughMat, boughTransforms.length);
  boughInstanced.castShadow = true;
  boughInstanced.receiveShadow = true;
  boughTransforms.forEach((m, i) => boughInstanced.setMatrixAt(i, m));
  boughInstanced.instanceMatrix.needsUpdate = true;
  group.add(boughInstanced);

  const snowInstanced = new THREE.InstancedMesh(snowTuftGeo, snowTuftMat, snowTransforms.length);
  snowInstanced.receiveShadow = true;
  snowTransforms.forEach((m, i) => snowInstanced.setMatrixAt(i, m));
  snowInstanced.instanceMatrix.needsUpdate = true;
  group.add(snowInstanced);

  // 3. Actual 3D Spiraling Catenary Fairy-Light Cord + 260 Warm Filament Bulbs + Soft Bokeh Halos!
  const wirePoints: THREE.Vector3[] = [];
  const spiralSteps = 180;
  for (let i = 0; i <= spiralSteps; i++) {
    const t = i / spiralSteps;
    const y = 1.05 + t * 5.3;
    const baseR = 2.32 * Math.pow(1 - t * 0.9, 0.92);
    const angle = t * Math.PI * 16.5;
    // Catenary swag dip every ~1.1 radians between branch rests
    const swag = Math.abs(Math.sin(angle * 3.5)) * 0.11 * (1 - t * 0.5);
    const r = baseR * (0.94 + 0.05 * Math.cos(angle * 7.0));
    wirePoints.push(new THREE.Vector3(Math.cos(angle) * r, y - swag, Math.sin(angle) * r));
  }
  const wireCurve = new THREE.CatmullRomCurve3(wirePoints);
  const wireGeo = new THREE.TubeGeometry(wireCurve, isMobile ? 160 : 260, 0.011, 5, false);
  const wireMesh = new THREE.Mesh(
    wireGeo,
    new THREE.MeshStandardMaterial({ color: '#14261a', roughness: 0.85 })
  );
  group.add(wireMesh);

  const bulbCount = isMobile ? 170 : 270;
  const bulbGeo = new THREE.SphereGeometry(0.036, 8, 8);
  bulbGeo.scale(0.85, 1.35, 0.85); // Classic teardrop Edison/fairy mini-bulb shape
  const bulbMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const bulbInstanced = new THREE.InstancedMesh(bulbGeo, bulbMat, bulbCount);

  const haloPositions = new Float32Array(bulbCount * 3);
  const haloColors = new Float32Array(bulbCount * 3);

  const bulbPalette = [
    new THREE.Color('#ffe294'), // Warm filament gold
    new THREE.Color('#ffad4d'), // Rich amber
    new THREE.Color('#fff5dc'), // Soft candlelight white
    new THREE.Color('#ff6448'), // Festive warm ruby
    new THREE.Color('#ffd26e'), // Champagne
  ];

  interface BulbMeta {
    baseColor: THREE.Color;
    phase: number;
    speed: number;
  }
  const bulbMetas: BulbMeta[] = [];
  const tempColor = new THREE.Color();

  for (let i = 0; i < bulbCount; i++) {
    const u = i / (bulbCount - 1);
    const pos = wireCurve.getPoint(u);
    pos.y -= 0.025; // Hang just beneath cord

    dummy.position.copy(pos);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    bulbInstanced.setMatrixAt(i, dummy.matrix);

    const baseColor = bulbPalette[i % bulbPalette.length];
    bulbInstanced.setColorAt(i, baseColor);

    haloPositions[i * 3] = pos.x;
    haloPositions[i * 3 + 1] = pos.y;
    haloPositions[i * 3 + 2] = pos.z;
    haloColors[i * 3] = baseColor.r;
    haloColors[i * 3 + 1] = baseColor.g;
    haloColors[i * 3 + 2] = baseColor.b;

    bulbMetas.push({
      baseColor,
      phase: i * 0.83,
      speed: 1.5 + (i % 5) * 0.42,
    });
  }
  bulbInstanced.instanceMatrix.needsUpdate = true;
  if (bulbInstanced.instanceColor) bulbInstanced.instanceColor.needsUpdate = true;
  group.add(bulbInstanced);

  // Soft dreamy bokeh glow sprites around every fairy bulb (subtle jewel halo, zero glare washout!)
  const haloGeo = new THREE.BufferGeometry();
  haloGeo.setAttribute('position', new THREE.BufferAttribute(haloPositions, 3));
  haloGeo.setAttribute('color', new THREE.BufferAttribute(haloColors, 3));
  const haloPoints = new THREE.Points(
    haloGeo,
    new THREE.PointsMaterial({
      map: pbr.warmGlowTex,
      size: 0.21,
      vertexColors: true,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  group.add(haloPoints);

  // 4. PBR Mirror-Gold, Clearcoat Candy-Crimson & Frosted Pearl Ornaments + Candy Canes!
  const ornamentCount = Math.min(isMobile ? 64 : 105, branchTips.length);
  const baubleGeo = new THREE.SphereGeometry(0.105, 16, 16);
  const baubleMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    roughness: 0.14,
    metalness: 0.88,
    clearcoat: 0.85,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.35,
  });
  const baubles = new THREE.InstancedMesh(baubleGeo, baubleMat, ornamentCount);

  const ornamentColors = [
    new THREE.Color('#c9182b'), // Candy-apple crimson
    new THREE.Color('#f0c052'), // 24K mirror gold
    new THREE.Color('#f7e8ce'), // Champagne pearl
    new THREE.Color('#9e1222'), // Deep ruby
    new THREE.Color('#d9dee8'), // Frosted silver
  ];

  const stepIdx = Math.max(1, Math.floor(branchTips.length / ornamentCount));
  for (let i = 0; i < ornamentCount; i++) {
    const tip = branchTips[(i * stepIdx + 3) % branchTips.length];
    dummy.position.set(tip.x * 0.92, tip.y - 0.1, tip.z * 0.92);
    const s = 0.76 + (i % 4) * 0.13;
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    baubles.setMatrixAt(i, dummy.matrix);
    baubles.setColorAt(i, ornamentColors[i % ornamentColors.length]);
  }
  baubles.instanceMatrix.needsUpdate = true;
  if (baubles.instanceColor) baubles.instanceColor.needsUpdate = true;
  group.add(baubles);

  // Hooked Striped Candy Canes (Merged into 1 draw call!)
  const caneCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.22, 0),
    new THREE.Vector3(0.03, 0.29, 0),
    new THREE.Vector3(0.09, 0.28, 0),
    new THREE.Vector3(0.11, 0.21, 0),
  ]);
  const caneProto = new THREE.TubeGeometry(caneCurve, 18, 0.018, 7, false);
  const caneTex = createWrappingTexture('#fff8f0', '#cf1d2e', 'stripes');
  caneTex.repeat.set(2, 6);
  const caneGeos: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 18; i++) {
    const tip = branchTips[(i * 19 + 7) % branchTips.length];
    if (tip.y > 5.4 || tip.y < 1.3) continue;
    const g = caneProto.clone();
    g.rotateY(Math.atan2(tip.x, tip.z));
    g.translate(tip.x * 0.95, tip.y - 0.24, tip.z * 0.95);
    caneGeos.push(g);
  }
  if (caneGeos.length > 0) {
    const canesMesh = new THREE.Mesh(
      safeMergeGeometries(caneGeos),
      new THREE.MeshStandardMaterial({ map: caneTex, roughness: 0.35 })
    );
    group.add(canesMesh);
  }

  // 5. Intricate 3D Bethlehem Multi-Ray Filigree Star Topper
  const starParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 8; i++) {
    const isMajor = i % 2 === 0;
    const rayLen = isMajor ? 0.54 : 0.36;
    const ray = new THREE.ConeGeometry(isMajor ? 0.1 : 0.07, rayLen, 4);
    ray.translate(0, rayLen * 0.5, 0);
    ray.rotateZ((i * Math.PI) / 4);
    starParts.push(ray);
  }
  // Front & back axial spikes for true 3D star depth
  for (const dir of [-1, 1]) {
    const spike = new THREE.ConeGeometry(0.08, 0.28, 4);
    spike.translate(0, 0.14, 0);
    spike.rotateX(dir * (Math.PI / 2));
    starParts.push(spike);
  }
  const starMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffe58f'),
    emissive: new THREE.Color('#ffb838'),
    emissiveIntensity: 1.45,
    roughness: 0.18,
    metalness: 0.85,
  });
  const starMesh = new THREE.Mesh(safeMergeGeometries(starParts), starMat);
  starMesh.position.y = 6.72;
  group.add(starMesh);

  const starHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: pbr.warmGlowTex,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    })
  );
  starHalo.position.y = 6.72;
  starHalo.scale.set(2.2, 2.2, 1);
  group.add(starHalo);

  // 6. Patterned Wrapped Christmas Gift Boxes & Satin Ribbons (Merged cleanly by material!)
  const wrapMats = [
    new THREE.MeshStandardMaterial({
      map: createWrappingTexture('#9e1b2a', '#e8c266', 'plaid'),
      roughness: 0.62,
    }),
    new THREE.MeshStandardMaterial({
      map: createWrappingTexture('#174a2e', '#d94141', 'plaid'),
      roughness: 0.65,
    }),
    new THREE.MeshStandardMaterial({
      map: createWrappingTexture('#1a355c', '#f2d280', 'dots'),
      roughness: 0.58,
    }),
    new THREE.MeshStandardMaterial({
      map: createWrappingTexture('#dfd1b8', '#a8202e', 'stripes'),
      roughness: 0.7,
    }),
  ];
  const goldRibbonMat = new THREE.MeshStandardMaterial({
    color: '#edd078',
    roughness: 0.28,
    metalness: 0.62,
  });
  const redRibbonMat = new THREE.MeshStandardMaterial({
    color: '#c81d30',
    roughness: 0.34,
    metalness: 0.25,
  });

  const boxBuckets: THREE.BufferGeometry[][] = [[], [], [], []];
  const goldRibbons: THREE.BufferGeometry[] = [];
  const redRibbons: THREE.BufferGeometry[] = [];

  const giftSpecs = [
    { x: -1.18, z: 1.22, w: 0.64, h: 0.52, d: 0.62, matIdx: 0, gold: true, rot: 0.32 },
    { x: -0.44, z: 1.52, w: 0.54, h: 0.44, d: 0.46, matIdx: 1, gold: true, rot: -0.22 },
    { x: 0.34, z: 1.56, w: 0.72, h: 0.58, d: 0.58, matIdx: 3, gold: false, rot: 0.48 },
    { x: 1.08, z: 1.24, w: 0.5, h: 0.5, d: 0.5, matIdx: 2, gold: true, rot: -0.45 },
    { x: 1.54, z: 0.48, w: 0.58, h: 0.42, d: 0.52, matIdx: 0, gold: true, rot: 0.8 },
    { x: -1.52, z: 0.45, w: 0.56, h: 0.64, d: 0.55, matIdx: 3, gold: false, rot: -0.6 },
    { x: -1.38, z: -0.58, w: 0.64, h: 0.46, d: 0.54, matIdx: 1, gold: true, rot: 0.25 },
    { x: 1.36, z: -0.52, w: 0.56, h: 0.52, d: 0.56, matIdx: 2, gold: true, rot: -0.35 },
    { x: -0.62, z: -1.38, w: 0.62, h: 0.5, d: 0.58, matIdx: 0, gold: true, rot: 0.15 },
    { x: 0.5, z: -1.32, w: 0.5, h: 0.42, d: 0.5, matIdx: 2, gold: true, rot: -0.5 },
    { x: 0.34, z: 1.56, y: 0.58, w: 0.38, h: 0.3, d: 0.38, matIdx: 0, gold: true, rot: 0.92 },
    { x: -1.18, z: 1.22, y: 0.52, w: 0.36, h: 0.28, d: 0.36, matIdx: 3, gold: false, rot: -0.25 },
  ];

  for (const g of giftSpecs) {
    const cy = (g.y ?? 0) + g.h / 2 + 0.02;
    const boxG = new THREE.BoxGeometry(g.w, g.h, g.d);
    // Lid overhang for realism
    const lidG = new THREE.BoxGeometry(g.w + 0.03, 0.08, g.d + 0.03);
    lidG.translate(0, g.h / 2 - 0.03, 0);
    const mergedBox = safeMergeGeometries([boxG, lidG]);
    mergedBox.rotateY(g.rot);
    mergedBox.translate(g.x, cy, g.z);
    boxBuckets[g.matIdx].push(mergedBox);

    const r1 = new THREE.BoxGeometry(g.w + 0.045, g.h + 0.025, 0.085);
    const r2 = new THREE.BoxGeometry(0.085, g.h + 0.025, g.d + 0.045);
    const bow = new THREE.TorusKnotGeometry(0.08, 0.022, 20, 6);
    bow.rotateX(Math.PI / 2);
    bow.translate(0, g.h / 2 + 0.055, 0);
    const mergedRib = safeMergeGeometries([r1, r2, bow]);
    mergedRib.rotateY(g.rot);
    mergedRib.translate(g.x, cy, g.z);
    (g.gold ? goldRibbons : redRibbons).push(mergedRib);
  }

  boxBuckets.forEach((arr, idx) => {
    if (arr.length === 0) return;
    const m = new THREE.Mesh(safeMergeGeometries(arr), wrapMats[idx]);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  });
  if (goldRibbons.length > 0) {
    const m = new THREE.Mesh(safeMergeGeometries(goldRibbons), goldRibbonMat);
    m.castShadow = true;
    group.add(m);
  }
  if (redRibbons.length > 0) {
    const m = new THREE.Mesh(safeMergeGeometries(redRibbons), redRibbonMat);
    m.castShadow = true;
    group.add(m);
  }

  // 7. Internalized Warm Radiance Lights (Radiates from inside trunk core — zero front hotspot or snow bleach!)
  const treeMidLight = new THREE.PointLight('#ffa842', 4.4, 13.0, 1.7);
  treeMidLight.position.set(0, 3.3, 0.0);
  group.add(treeMidLight);

  const giftLight = new THREE.PointLight('#ffb04d', 1.35, 6.2, 1.9);
  giftLight.position.set(0, 1.35, 2.55);
  group.add(giftLight);

  const starLight = new THREE.PointLight('#ffd46e', 4.8, 8.5, 1.7);
  starLight.position.set(0, 6.85, 0.15);
  group.add(starLight);

  function update(elapsed: number) {
    starMesh.rotation.y = Math.sin(elapsed * 0.55) * 0.35;
    const haloScale = 1.95 + Math.sin(elapsed * 2.5) * 0.18;
    starHalo.scale.set(haloScale, haloScale, 1);
    treeMidLight.intensity = 4.4 + Math.sin(elapsed * 2.1) * 0.35;

    for (let i = 0; i < bulbMetas.length; i++) {
      const m = bulbMetas[i];
      const twinkle = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(elapsed * m.speed + m.phase));
      tempColor.copy(m.baseColor).multiplyScalar(twinkle * 1.18);
      bulbInstanced.setColorAt(i, tempColor);
    }
    if (bulbInstanced.instanceColor) {
      bulbInstanced.instanceColor.needsUpdate = true;
    }
  }

  return { group, update };
}
