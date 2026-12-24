import * as THREE from 'three';
import { LANDMARKS } from '../config/sceneConfig';
import { getGroundHeight } from './createSnowGround';
import { PBRMaterialLibrary, safeMergeGeometries } from './pbrStudio';

export interface CabinSystem {
  group: THREE.Group;
  update: (elapsed: number, delta: number) => void;
}

/**
 * Creates a frosted-edge glass window pane texture so clear center reveals the
 * real 3D interior room while edges hold delicate icy snow crystals.
 */
function createWindowFrostAlphaTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 52, 128, 128, 168);
  g.addColorStop(0.0, 'rgba(255, 250, 236, 0.14)');
  g.addColorStop(0.7, 'rgba(225, 240, 255, 0.34)');
  g.addColorStop(1.0, 'rgba(235, 246, 255, 0.78)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

/**
 * Creates a translucent volumetric light cone mesh spilling warm golden light
 * downward from lanterns or outward from cabin windows.
 */
export function createVolumetricLightBeam(
  topR: number,
  bottomR: number,
  height: number,
  colorHex: string,
  opacity: number
): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(topR, bottomR, height, 18, 1, true);
  geo.translate(0, -height / 2, 0);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormalV = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        // Ultra-soft Gaussian-like Fresnel & vertical atmospheric fade (zero hard cone edges!)
        float edgeSoft = pow(abs(dot(vNormalV, vViewDir)), 2.9);
        float vertFade = smoothstep(0.0, 0.35, vUv.y) * pow(vUv.y, 1.25) * smoothstep(1.0, 0.78, vUv.y);
        float a = edgeSoft * vertFade * uOpacity;
        gl_FragColor = vec4(uColor, a);
      }
    `,
  });

  return new THREE.Mesh(geo, mat);
}

export function createCabin(pbr: PBRMaterialLibrary): CabinSystem {
  const group = new THREE.Group();
  group.name = 'NordicLogChalet';

  const basePos = LANDMARKS.cabin;
  const baseY = getGroundHeight(basePos.x, basePos.z);
  group.position.set(basePos.x, baseY - 0.06, basePos.z);
  group.rotation.y = 0.44;

  // PBR Materials
  const logMat = new THREE.MeshStandardMaterial({
    map: pbr.woodAlbedoMap,
    normalMap: pbr.woodNormalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughness: 0.78,
    metalness: 0.02,
    envMapIntensity: 0.6,
  });

  const logCutEndMat = new THREE.MeshStandardMaterial({
    color: '#c89e6e',
    normalMap: pbr.woodNormalMap,
    roughness: 0.82,
  });

  const darkBeamMat = new THREE.MeshStandardMaterial({
    color: '#341e11',
    normalMap: pbr.woodNormalMap,
    roughness: 0.85,
  });

  const stoneMat = new THREE.MeshStandardMaterial({
    map: pbr.stoneAlbedoMap,
    normalMap: pbr.stoneNormalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughness: 0.9,
  });

  const roofSnowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#dfebfc'),
    normalMap: pbr.snowNormalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.72,
    envMapIntensity: 0.75,
  });

  const roofShingleMat = new THREE.MeshStandardMaterial({
    color: '#1e222b',
    roughness: 0.88,
  });

  const bodyW = 5.3;
  const bodyD = 4.4;
  const wallBaseY = 0.52;

  // =========================================================================
  // 1. Stone Masonry Plinth & Sculpted 52-Stone Chimney (Merged = 1 Draw Call!)
  // =========================================================================
  const stoneGeos: THREE.BufferGeometry[] = [];
  const plinth = new THREE.BoxGeometry(bodyW + 0.35, 0.56, bodyD + 0.35);
  plinth.translate(0, 0.28, 0);
  stoneGeos.push(plinth);

  // Porch stone steps
  for (let s = 0; s < 2; s++) {
    const step = new THREE.BoxGeometry(1.85 + s * 0.25, 0.19, 0.48);
    step.translate(0, 0.34 - s * 0.18, bodyD / 2 + 1.48 + s * 0.36);
    stoneGeos.push(step);
  }

  // Sculpted river-stone chimney stack rising through left roof slope
  const chimX = -1.45;
  const chimZ = -0.55;
  const chimCore = new THREE.BoxGeometry(0.86, 3.6, 0.86);
  chimCore.translate(chimX, 4.95, chimZ);
  stoneGeos.push(chimCore);

  const cobbleProto = new THREE.DodecahedronGeometry(0.19, 0);
  for (let row = 0; row < 11; row++) {
    const cy = 3.5 + row * 0.31;
    for (let c = 0; c < 8; c++) {
      const ang = (c / 8) * Math.PI * 2 + row * 0.4;
      const g = cobbleProto.clone();
      g.scale(1.15, 0.78, 1.0);
      g.rotateY(ang);
      g.translate(chimX + Math.cos(ang) * 0.42, cy, chimZ + Math.sin(ang) * 0.42);
      stoneGeos.push(g);
    }
  }
  const stoneStructure = new THREE.Mesh(safeMergeGeometries(stoneGeos), stoneMat);
  stoneStructure.castShadow = true;
  stoneStructure.receiveShadow = true;
  group.add(stoneStructure);

  // =========================================================================
  // 2. Real 3D Stacked Cylindrical Timber Logs with Window Openings (1 Draw Call!)
  // =========================================================================
  const logGeos: THREE.BufferGeometry[] = [];
  const endCapGeos: THREE.BufferGeometry[] = [];
  const logR = 0.155;
  const logRows = 11;
  const rowStep = 0.27;
  const overhang = 0.34;

  const pushLogX = (x0: number, x1: number, y: number, z: number, withOuterCaps: boolean) => {
    const len = x1 - x0;
    if (len <= 0.05) return;
    const cyl = new THREE.CylinderGeometry(logR, logR, len, 10, 1, true);
    cyl.rotateZ(Math.PI / 2);
    cyl.translate((x0 + x1) / 2, y, z);
    logGeos.push(cyl);

    if (withOuterCaps) {
      for (const side of [-1, 1]) {
        const cap = new THREE.CircleGeometry(logR * 0.96, 10);
        cap.rotateY(side * (Math.PI / 2));
        cap.translate(side > 0 ? x1 : x0, y, z);
        endCapGeos.push(cap);
      }
    }
  };

  const pushLogZ = (z0: number, z1: number, y: number, x: number, withOuterCaps: boolean) => {
    const len = z1 - z0;
    if (len <= 0.05) return;
    const cyl = new THREE.CylinderGeometry(logR, logR, len, 10, 1, true);
    cyl.rotateX(Math.PI / 2);
    cyl.translate(x, y, (z0 + z1) / 2);
    logGeos.push(cyl);

    if (withOuterCaps) {
      for (const side of [-1, 1]) {
        const cap = new THREE.CircleGeometry(logR * 0.96, 10);
        if (side < 0) cap.rotateY(Math.PI);
        cap.translate(x, y, side > 0 ? z1 : z0);
        endCapGeos.push(cap);
      }
    }
  };

  const halfW = bodyW / 2;
  const halfD = bodyD / 2;

  for (let row = 0; row < logRows; row++) {
    const yFrontBack = wallBaseY + logR + row * rowStep;
    const yLeftRight = yFrontBack + rowStep * 0.5; // Classic interlocking saddle-notch offset!

    // Back wall (-Z): solid full logs
    pushLogX(-halfW - overhang, halfW + overhang, yFrontBack, -halfD, true);

    // Front wall (+Z): door opening x in [-0.58, 0.58] (rows 0..7) + windows x in [-2.12, -1.02] & [1.02, 2.12] (rows 3..7)
    const inDoor = row <= 7;
    const inFrontWin = row >= 3 && row <= 7;

    if (!inDoor && !inFrontWin) {
      pushLogX(-halfW - overhang, halfW + overhang, yFrontBack, halfD, true);
    } else if (inDoor && !inFrontWin) {
      pushLogX(-halfW - overhang, -0.58, yFrontBack, halfD, true);
      pushLogX(0.58, halfW + overhang, yFrontBack, halfD, true);
    } else {
      // Both door & flanking windows open on this course
      pushLogX(-halfW - overhang, -2.12, yFrontBack, halfD, true);
      pushLogX(-1.02, -0.58, yFrontBack, halfD, false);
      pushLogX(0.58, 1.02, yFrontBack, halfD, false);
      pushLogX(2.12, halfW + overhang, yFrontBack, halfD, true);
    }

    // Left wall (-X): solid cozy logs
    pushLogZ(-halfD - overhang, halfD + overhang, yLeftRight, -halfW, true);

    // Right wall (+X, facing courtyard & tree!): large picture window z in [-0.65, 0.95] (rows 3..7)
    if (row >= 3 && row <= 7) {
      pushLogZ(-halfD - overhang, -0.65, yLeftRight, halfW, true);
      pushLogZ(0.95, halfD + overhang, yLeftRight, halfW, true);
    } else {
      pushLogZ(-halfD - overhang, halfD + overhang, yLeftRight, halfW, true);
    }
  }

  // Stacked Horizontal Gable Logs (Front & Back Triangles, tapering to roof ridge)
  const gableBaseY = wallBaseY + logRows * rowStep + logR;
  const gableRows = 8;
  for (let gr = 0; gr < gableRows; gr++) {
    const gy = gableBaseY + gr * rowStep;
    const t = (gr + 0.5) / gableRows;
    const spanHalf = halfW * (1 - t * 0.94);

    // Back gable solid
    pushLogX(-spanHalf, spanHalf, gy, -halfD, false);

    // Front gable with cozy attic window opening x in [-0.46, 0.46] on rows 2..4
    if (gr >= 2 && gr <= 4 && spanHalf > 0.65) {
      pushLogX(-spanHalf, -0.46, gy, halfD, false);
      pushLogX(0.46, spanHalf, gy, halfD, false);
    } else {
      pushLogX(-spanHalf, spanHalf, gy, halfD, false);
    }
  }

  const mergedLogs = new THREE.Mesh(safeMergeGeometries(logGeos), logMat);
  mergedLogs.castShadow = true;
  mergedLogs.receiveShadow = true;
  group.add(mergedLogs);

  const mergedCaps = new THREE.Mesh(safeMergeGeometries(endCapGeos), logCutEndMat);
  group.add(mergedCaps);

  // =========================================================================
  // 3. Real 3D Cozy Parallax Interior Room Visible Through Crystal-Clear Windows!
  // =========================================================================
  const interiorGroup = new THREE.Group();
  const warmPlankMat = new THREE.MeshStandardMaterial({
    color: '#3a1f10',
    normalMap: pbr.woodNormalMap,
    roughness: 0.88,
    side: THREE.BackSide,
  });

  // Interior room shell (rich dark walnut walls so glowing lamps, hearth & tree pop with deep 3D parallax!)
  const roomBox = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.32, 2.95, bodyD - 0.32), warmPlankMat);
  roomBox.position.set(0, wallBaseY + 1.48, 0);
  interiorGroup.add(roomBox);

  // Exposed interior ceiling rafters visible through windows
  for (let rb = -2; rb <= 2; rb++) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.4, 0.14, 0.14), darkBeamMat);
    beam.position.set(0, wallBaseY + 2.75, rb * 0.82);
    interiorGroup.add(beam);
  }

  // Attic warm timber room + hanging golden star lantern visible through upper gable window!
  const atticRoom = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 1.5, 1.8),
    new THREE.MeshStandardMaterial({ color: '#422312', roughness: 0.9, side: THREE.BackSide })
  );
  atticRoom.position.set(0, gableBaseY + 0.9, halfD - 0.95);
  interiorGroup.add(atticRoom);

  const atticStarLamp = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    new THREE.MeshBasicMaterial({ color: '#ffe294' })
  );
  atticStarLamp.position.set(0, gableBaseY + 0.92, halfD - 0.65);
  interiorGroup.add(atticStarLamp);

  const atticLight = new THREE.PointLight('#ff9e3d', 3.5, 3.0, 1.6);
  atticLight.position.set(0, gableBaseY + 0.9, halfD - 0.55);
  interiorGroup.add(atticLight);

  // Left side of room (visible through Left Front Window): Indoor Stone Hearth + Glowing Fire + Cozy Armchair!
  const indoorHearth = new THREE.Mesh(
    new THREE.BoxGeometry(1.45, 2.35, 0.65),
    stoneMat
  );
  indoorHearth.position.set(-1.55, wallBaseY + 1.18, -0.45);
  interiorGroup.add(indoorHearth);

  const indoorFirebox = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.64, 0.3),
    new THREE.MeshBasicMaterial({ color: '#ff8a24' })
  );
  indoorFirebox.position.set(-1.55, wallBaseY + 0.46, -0.1);
  interiorGroup.add(indoorFirebox);

  // Cozy crimson wingback armchair angled in front of indoor hearth
  const chairMat = new THREE.MeshStandardMaterial({ color: '#7a1824', roughness: 0.88 });
  const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.42, 0.68), chairMat);
  chairSeat.position.set(-1.52, wallBaseY + 0.25, 0.95);
  chairSeat.rotation.y = 2.75;
  const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.88, 0.16), chairMat);
  chairBack.position.set(-1.58, wallBaseY + 0.68, 1.22);
  chairBack.rotation.y = 2.75;
  interiorGroup.add(chairSeat, chairBack);

  // Right side of room (visible through Right Front Window & Courtyard Side Window):
  // Dining Table + Glowing Amber Table Lamp + Lit Indoor Mini Tree + Bookshelf!
  const inTable = new THREE.Mesh(
    new THREE.BoxGeometry(1.25, 0.76, 0.82),
    new THREE.MeshStandardMaterial({ color: '#5c3319', roughness: 0.75 })
  );
  inTable.position.set(1.45, wallBaseY + 0.38, 0.85);
  interiorGroup.add(inTable);

  const lampStand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.07, 0.28, 8),
    new THREE.MeshStandardMaterial({ color: '#d9ac54', metalness: 0.8, roughness: 0.3 })
  );
  lampStand.position.set(1.42, wallBaseY + 0.9, 0.85);
  const tableLampShade = new THREE.Mesh(
    new THREE.ConeGeometry(0.2, 0.24, 14),
    new THREE.MeshBasicMaterial({ color: '#ffe6a3' })
  );
  tableLampShade.position.set(1.42, wallBaseY + 1.08, 0.85);
  interiorGroup.add(lampStand, tableLampShade);

  // Lit tabletop mini spruce visible right inside the window
  const miniIndoorTree = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 0.88, 10),
    new THREE.MeshStandardMaterial({ color: '#174f2e', roughness: 0.82 })
  );
  miniIndoorTree.position.set(1.85, wallBaseY + 1.18, 0.15);
  interiorGroup.add(miniIndoorTree);

  // Warm Hanging Chandelier Ring in Room Center
  const chandelier = new THREE.Mesh(
    new THREE.TorusGeometry(0.38, 0.035, 8, 16),
    new THREE.MeshBasicMaterial({ color: '#ffd984' })
  );
  chandelier.rotation.x = Math.PI / 2;
  chandelier.position.set(0.2, wallBaseY + 2.22, 0.3);
  interiorGroup.add(chandelier);

  // Calibrated warm interior lights sculpting 3D room depth without washing out walls
  const interiorRoomLight = new THREE.PointLight('#ff9a38', 7.2, 7.5, 1.5);
  interiorRoomLight.position.set(1.35, wallBaseY + 1.45, 0.75);
  interiorGroup.add(interiorRoomLight);

  const indoorHearthLight = new THREE.PointLight('#ff7b24', 6.5, 6.5, 1.5);
  indoorHearthLight.position.set(-1.5, wallBaseY + 0.95, 0.45);
  interiorGroup.add(indoorHearthLight);

  group.add(interiorGroup);

  // =========================================================================
  // 4. Framed Timber Window Sashes + Crystal-Clear Reflective Frosted-Corner Glass
  // =========================================================================
  const glassFrostTex = createWindowFrostAlphaTexture();
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#dcecff',
    alphaMap: glassFrostTex,
    transparent: true,
    opacity: 0.22,
    roughness: 0.12,
    metalness: 0.05,
    reflectivity: 0.9,
    envMapIntensity: 1.1,
  });

  const trimGeos: THREE.BufferGeometry[] = [];
  const winSnowGeos: THREE.BufferGeometry[] = [];

  function buildFramedWindow(
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    rotY: number
  ) {
    const pushTrim = (bw: number, bh: number, bd: number, ox: number, oy: number, oz: number) => {
      const b = new THREE.BoxGeometry(bw, bh, bd);
      b.translate(ox, oy, oz);
      b.rotateY(rotY);
      b.translate(cx, cy, cz);
      trimGeos.push(b);
    };

    // Outer casing + muntin crossbars
    const depth = 0.34;
    pushTrim(w + 0.18, 0.1, depth, 0, h / 2 + 0.05, 0);
    pushTrim(w + 0.26, 0.11, depth + 0.1, 0, -h / 2 - 0.05, 0.03);
    pushTrim(0.1, h + 0.1, depth, -w / 2 - 0.05, 0, 0);
    pushTrim(0.1, h + 0.1, depth, w / 2 + 0.05, 0, 0);
    pushTrim(0.055, h, 0.06, 0, 0, 0.06);
    pushTrim(w, 0.055, 0.06, 0, 0, 0.06);

    // Snow resting on exterior window sill
    const sillSnow = new THREE.BoxGeometry(w + 0.22, 0.08, 0.16);
    sillSnow.translate(0, -h / 2 + 0.02, depth / 2 + 0.04);
    sillSnow.rotateY(rotY);
    sillSnow.translate(cx, cy, cz);
    winSnowGeos.push(sillSnow);

    // Semi-transparent glass pane
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat);
    pane.position.set(cx, cy, cz);
    pane.rotation.y = rotY;
    pane.translateZ(0.05);
    group.add(pane);
  }

  const winCenterY = wallBaseY + 5.5 * rowStep;
  buildFramedWindow(-1.57, winCenterY, halfD, 1.1, 1.32, 0);
  buildFramedWindow(1.57, winCenterY, halfD, 1.1, 1.32, 0);
  buildFramedWindow(0, gableBaseY + 3.5 * rowStep, halfD, 0.92, 0.84, 0);
  buildFramedWindow(halfW, winCenterY + 0.12, 0.15, 1.6, 1.32, Math.PI / 2);

  // =========================================================================
  // 5. Steep Nordic Roof, Exposed Rafters, Organic Snow Cornices & 30 Icicles
  // =========================================================================
  const ridgeApexY = gableBaseY + gableRows * rowStep + 0.15;
  const roofSlopeLen = 3.85;
  const roofLenZ = 5.95;
  const roofCenterZ = 0.28;
  const roofAngle = Math.atan2(gableRows * rowStep + 0.15, halfW);

  const roofShingles: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1] as const) {
    const shingle = new THREE.BoxGeometry(roofSlopeLen, 0.16, roofLenZ);
    shingle.translate(side * (roofSlopeLen / 2 - 0.06), -0.05, 0);
    shingle.rotateZ(-side * roofAngle);
    shingle.translate(0, ridgeApexY, roofCenterZ);
    roofShingles.push(shingle);

    // Thick organic roof snow blanket + rounded cornice lip along eaves
    const snowSheet = new THREE.BoxGeometry(roofSlopeLen + 0.1, 0.28, roofLenZ + 0.16);
    // Slightly perturb upper vertices for natural wind-drifted snow contour
    const sPos = snowSheet.attributes.position;
    for (let i = 0; i < sPos.count; i++) {
      if (sPos.getY(i) > 0) {
        const vx = sPos.getX(i);
        const vz = sPos.getZ(i);
        sPos.setY(i, sPos.getY(i) + Math.sin(vx * 1.8 + vz * 1.4) * 0.045);
      }
    }
    snowSheet.computeVertexNormals();
    snowSheet.translate(side * (roofSlopeLen / 2 - 0.04), 0.17, 0);
    snowSheet.rotateZ(-side * roofAngle);
    snowSheet.translate(0, ridgeApexY, roofCenterZ);
    winSnowGeos.push(snowSheet);

    // Exposed timber rafter tails under eaves
    for (let r = 0; r < 9; r++) {
      const rz = -roofLenZ / 2 + 0.35 + r * ((roofLenZ - 0.7) / 8);
      const rafter = new THREE.BoxGeometry(roofSlopeLen + 0.12, 0.12, 0.1);
      rafter.translate(side * (roofSlopeLen / 2 - 0.02), -0.16, rz);
      rafter.rotateZ(-side * roofAngle);
      rafter.translate(0, ridgeApexY, roofCenterZ);
      trimGeos.push(rafter);
    }
  }

  // Pillowy snow ridge roll along roof peak
  const ridgeRoll = new THREE.CylinderGeometry(0.28, 0.3, roofLenZ + 0.18, 12);
  ridgeRoll.rotateX(Math.PI / 2);
  ridgeRoll.translate(0, ridgeApexY + 0.22, roofCenterZ);
  winSnowGeos.push(ridgeRoll);

  // Chimney snow cap
  const chimSnow = new THREE.SphereGeometry(0.58, 12, 8);
  chimSnow.scale(1.0, 0.28, 1.0);
  chimSnow.translate(chimX, 6.82, chimZ);
  winSnowGeos.push(chimSnow);

  group.add(new THREE.Mesh(safeMergeGeometries(roofShingles), roofShingleMat));

  // Refractive Ice-Crystal Icicles Merged into 1 Single Physical Mesh!
  const icicleGeos: THREE.BufferGeometry[] = [];
  const icicleProto = new THREE.ConeGeometry(0.032, 0.42, 6);
  icicleProto.rotateX(Math.PI);
  for (let i = 0; i < 16; i++) {
    const iz = -2.45 + i * 0.35 + roofCenterZ;
    for (const side of [-1, 1]) {
      const g = icicleProto.clone();
      const sy = 0.6 + ((i * 11 + (side > 0 ? 3 : 0)) % 6) * 0.22;
      g.scale(1, sy, 1);
      const eaveX = side * (Math.cos(roofAngle) * roofSlopeLen - 0.04);
      const eaveY = ridgeApexY - Math.sin(roofAngle) * roofSlopeLen;
      g.translate(eaveX, eaveY - sy * 0.16, iz);
      icicleGeos.push(g);
    }
  }
  const iciclesMesh = new THREE.Mesh(
    safeMergeGeometries(icicleGeos),
    new THREE.MeshPhysicalMaterial({
      color: '#d8eeff',
      roughness: 0.1,
      metalness: 0.05,
      transmission: 0.68,
      ior: 1.31,
      transparent: true,
      opacity: 0.88,
    })
  );
  group.add(iciclesMesh);

  // =========================================================================
  // 6. Covered Veranda Deck, Balustrade Railings, Stacked Firewood & Wooden Sled!
  // =========================================================================
  const porchZ = halfD + 0.78;
  const deckG = new THREE.BoxGeometry(bodyW + 0.25, 0.18, 1.56);
  deckG.translate(0, 0.48, porchZ);
  trimGeos.push(deckG);

  // Veranda posts & carved railings flanking central steps
  for (const px of [-2.45, -0.96, 0.96, 2.45]) {
    const post = new THREE.BoxGeometry(0.16, 2.86, 0.16);
    post.translate(px, 1.96, halfD + 1.42);
    trimGeos.push(post);
  }

  for (const side of [-1, 1]) {
    const xStart = side * 0.96;
    const xEnd = side * 2.45;
    const cx = (xStart + xEnd) / 2;
    const railLen = Math.abs(xEnd - xStart);

    const topRail = new THREE.BoxGeometry(railLen, 0.09, 0.11);
    topRail.translate(cx, 1.24, halfD + 1.42);
    trimGeos.push(topRail);

    const railSnow = new THREE.BoxGeometry(railLen * 0.92, 0.055, 0.09);
    railSnow.translate(cx, 1.31, halfD + 1.42);
    winSnowGeos.push(railSnow);

    const botRail = new THREE.BoxGeometry(railLen, 0.07, 0.09);
    botRail.translate(cx, 0.68, halfD + 1.42);
    trimGeos.push(botRail);

    for (let b = 1; b <= 4; b++) {
      const bx = xStart + (xEnd - xStart) * (b / 5);
      const baluster = new THREE.BoxGeometry(0.055, 0.54, 0.055);
      baluster.translate(bx, 0.96, halfD + 1.42);
      trimGeos.push(baluster);
    }
  }

  // Front Timber Door + Lush Pine Wreath with Red Berries
  const doorCasing = new THREE.BoxGeometry(1.26, 2.32, 0.28);
  doorCasing.translate(0, wallBaseY + 1.14, halfD);
  trimGeos.push(doorCasing);

  const doorSlab = new THREE.Mesh(
    new THREE.BoxGeometry(1.06, 2.18, 0.14),
    new THREE.MeshStandardMaterial({
      color: '#5a2c16',
      normalMap: pbr.woodNormalMap,
      roughness: 0.72,
    })
  );
  doorSlab.position.set(0, wallBaseY + 1.1, halfD + 0.08);
  group.add(doorSlab);

  const wreath = new THREE.Mesh(
    new THREE.TorusGeometry(0.3, 0.085, 10, 24),
    new THREE.MeshStandardMaterial({ color: '#174f2c', roughness: 0.86 })
  );
  wreath.position.set(0, wallBaseY + 1.52, halfD + 0.18);
  group.add(wreath);

  const wreathBow = new THREE.Mesh(
    new THREE.TorusKnotGeometry(0.08, 0.025, 20, 6),
    new THREE.MeshStandardMaterial({ color: '#c91e30', roughness: 0.45 })
  );
  wreathBow.position.set(0, wallBaseY + 1.22, halfD + 0.22);
  group.add(wreathBow);

  // Stacked Split-Firewood Pile on Right Porch Under Window
  const firewoodGeos: THREE.BufferGeometry[] = [];
  const fwProto = new THREE.CylinderGeometry(0.072, 0.078, 0.56, 7);
  fwProto.rotateX(Math.PI / 2);
  for (let row = 0; row < 4; row++) {
    const count = 5 - (row % 2);
    for (let c = 0; c < count; c++) {
      const g = fwProto.clone();
      g.translate(
        1.25 + c * 0.155 + (row % 2) * 0.075,
        0.64 + row * 0.135,
        halfD + 0.36
      );
      firewoodGeos.push(g);
    }
  }
  group.add(new THREE.Mesh(safeMergeGeometries(firewoodGeos), logCutEndMat));

  // Vintage Curved Wooden Toboggan / Sled Leaning Against Left Porch Railing!
  const sledGroup = new THREE.Group();
  const sledSlats: THREE.BufferGeometry[] = [];
  for (let s = -2; s <= 2; s++) {
    const slat = new THREE.BoxGeometry(0.075, 1.08, 0.025);
    slat.translate(s * 0.095, 0.54, 0.06);
    sledSlats.push(slat);
  }
  for (const rx of [-0.2, 0.2]) {
    const runner = new THREE.BoxGeometry(0.03, 1.18, 0.09);
    runner.translate(rx, 0.58, 0);
    sledSlats.push(runner);
  }
  const sledMesh = new THREE.Mesh(
    safeMergeGeometries(sledSlats),
    new THREE.MeshStandardMaterial({ color: '#7a3b1e', roughness: 0.68 })
  );
  sledGroup.add(sledMesh);
  sledGroup.position.set(-1.72, 0.02, halfD + 1.62);
  sledGroup.rotation.set(-0.26, 0.18, -0.08);
  group.add(sledGroup);

  const mergedTrims = new THREE.Mesh(safeMergeGeometries(trimGeos), darkBeamMat);
  mergedTrims.castShadow = true;
  mergedTrims.receiveShadow = true;
  group.add(mergedTrims);

  const mergedWinSnow = new THREE.Mesh(safeMergeGeometries(winSnowGeos), roofSnowMat);
  mergedWinSnow.receiveShadow = true;
  group.add(mergedWinSnow);

  // =========================================================================
  // 7. Porch Brass Lantern, Volumetric Light Cone, Eave Fairy Bulbs & Billowing Smoke
  // =========================================================================
  const lanternBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 12, 12),
    new THREE.MeshBasicMaterial({ color: '#ffe39e' })
  );
  lanternBulb.position.set(0.76, 2.74, halfD + 1.15);
  group.add(lanternBulb);

  const porchLight = new THREE.PointLight('#ff9d42', 9.0, 13.0, 1.65);
  porchLight.position.set(0.76, 2.6, halfD + 1.38);
  group.add(porchLight);

  // Soft volumetric warm light shaft under porch lantern
  const porchBeam = createVolumetricLightBeam(0.14, 1.45, 2.4, '#ffb45c', 0.09);
  porchBeam.position.set(0.76, 2.7, halfD + 1.15);
  group.add(porchBeam);

  // Warm window light spilling out onto courtyard snow
  const sideWindowLight = new THREE.PointLight('#ff9638', 7.5, 11.5, 1.65);
  sideWindowLight.position.set(halfW + 0.85, winCenterY, 0.15);
  group.add(sideWindowLight);

  // Eave fairy lights lining front gable (Merged into 1 InstancedMesh!)
  const eaveCount = 23;
  const eaveInst = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.042, 8, 8),
    new THREE.MeshBasicMaterial({ color: '#ffd685' }),
    eaveCount
  );
  const dummy = new THREE.Object3D();
  for (let i = 0; i < eaveCount; i++) {
    const t = i / (eaveCount - 1);
    const x = -2.85 + t * 5.7;
    const distFromApex = Math.abs(x);
    const y = ridgeApexY - Math.tan(roofAngle) * distFromApex - 0.1;
    dummy.position.set(x, y, halfD + 1.56);
    dummy.updateMatrix();
    eaveInst.setMatrixAt(i, dummy.matrix);
  }
  eaveInst.instanceMatrix.needsUpdate = true;
  group.add(eaveInst);

  // Billowing Wispy Moonlit Chimney Smoke Sprites
  interface SmokePuff {
    sprite: THREE.Sprite;
    age: number;
    life: number;
    driftX: number;
  }
  const smokePuffs: SmokePuff[] = [];
  for (let i = 0; i < 11; i++) {
    const sMat = new THREE.SpriteMaterial({
      map: pbr.mistCloudTex,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    const puff = new THREE.Sprite(sMat);
    group.add(puff);
    smokePuffs.push({
      sprite: puff,
      age: (i / 11) * 6.2,
      life: 6.2,
      driftX: 0.28 + (i % 3) * 0.1,
    });
  }

  function update(elapsed: number, delta: number) {
    const pulse = 1.0 + Math.sin(elapsed * 3.6) * 0.04 + Math.sin(elapsed * 7.1) * 0.025;
    porchLight.intensity = 9.0 * pulse;
    sideWindowLight.intensity = 7.5 * pulse;
    interiorRoomLight.intensity = 7.2 * pulse;
    indoorHearthLight.intensity = 6.5 * (1.0 + Math.sin(elapsed * 9.2) * 0.12);

    for (const p of smokePuffs) {
      p.age = (p.age + delta) % p.life;
      const t = p.age / p.life;
      p.sprite.position.set(
        chimX + Math.sin(elapsed * 0.75 + p.age) * 0.25 + t * p.driftX * 3.8,
        6.98 + t * 5.0,
        chimZ - t * 1.2
      );
      const scale = 0.85 + t * 2.85;
      p.sprite.scale.set(scale * 1.35, scale * 0.9, 1);
      (p.sprite.material as THREE.SpriteMaterial).opacity = Math.sin(t * Math.PI) * 0.3;
    }
  }

  return { group, update };
}
