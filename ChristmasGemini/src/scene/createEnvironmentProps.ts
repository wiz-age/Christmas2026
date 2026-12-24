import * as THREE from 'three';
import { LANDMARKS } from '../config/sceneConfig';
import { getGroundHeight } from './createSnowGround';
import { createVolumetricLightBeam } from './createCabin';
import { createPineBoughTexture } from './createChristmasTree';
import { PBRMaterialLibrary, safeMergeGeometries } from './pbrStudio';

/**
 * Builds a botanical multi-bough alpha-tested Nordic forest fir prototype using
 * radiating pine-needle frond clusters + branch-tip snow pillows (3 draw calls for 135 trees!).
 */
function buildForestFirPrototypes(): {
  trunkGeo: THREE.BufferGeometry;
  foliageGeo: THREE.BufferGeometry;
  snowGeo: THREE.BufferGeometry;
} {
  const trunkParts: THREE.BufferGeometry[] = [];
  const trunk = new THREE.CylinderGeometry(0.08, 0.28, 6.3, 7);
  trunk.translate(0, 3.15, 0);
  trunkParts.push(trunk);

  // Crisp pointed evergreen leader spire at top of tree (eliminates flat T-top!)
  const core = new THREE.ConeGeometry(1.12, 5.6, 8);
  core.translate(0, 3.7, 0);
  trunkParts.push(core);

  const spire = new THREE.ConeGeometry(0.32, 1.45, 7);
  spire.translate(0, 6.65, 0);
  trunkParts.push(spire);

  const foliageParts: THREE.BufferGeometry[] = [];
  const snowParts: THREE.BufferGeometry[] = [];

  // Lightweight 1x2 curved frond prototype for distant forest boughs (identical look, 55% fewer tris!)
  const frondProto = new THREE.PlaneGeometry(1.12, 1.5, 1, 2);
  const fp = frondProto.attributes.position;
  for (let i = 0; i < fp.count; i++) {
    const y = fp.getY(i);
    const t = (y + 0.75) / 1.5;
    fp.setZ(i, Math.sin(t * Math.PI) * 0.09 - t * t * 0.18);
  }
  frondProto.rotateX(-Math.PI / 2);
  frondProto.translate(0, 0, 0.72);
  frondProto.computeVertexNormals();

  const whorls = 8;
  for (let w = 0; w < whorls; w++) {
    const t = w / (whorls - 1);
    const y = 1.35 + t * 4.85;
    // Taper upper whorls tightly and pitch downward so crown forms a natural pointed spire
    const radius = 2.05 * Math.pow(1 - t * 0.9, 1.05);
    const count = Math.max(4, Math.round(7 - t * 3));

    for (let b = 0; b < count; b++) {
      const az = (b / count) * Math.PI * 2 + w * 1.15;
      const pitch = 0.36 + t * 0.18;
      const bScale = 0.42 + radius * 0.54;

      const frond = frondProto.clone();
      frond.scale(bScale, bScale, bScale);
      frond.rotateX(pitch);
      frond.rotateY(Math.atan2(Math.cos(az), Math.sin(az)));
      frond.translate(Math.cos(az) * 0.12, y, Math.sin(az) * 0.12);
      foliageParts.push(frond);

      // Slim delicate snow dusting tucked naturally along upper bough (no chunky round blobs!)
      if ((w + b) % 2 === 0 && t < 0.88) {
        const snow = frondProto.clone();
        snow.scale(bScale * 0.68, bScale * 0.68, bScale * 0.65);
        snow.rotateX(pitch * 0.94);
        snow.rotateY(Math.atan2(Math.cos(az), Math.sin(az)));
        snow.translate(Math.cos(az) * 0.16, y + 0.055, Math.sin(az) * 0.16);
        snowParts.push(snow);
      }
    }
  }

  return {
    trunkGeo: safeMergeGeometries(trunkParts),
    foliageGeo: safeMergeGeometries(foliageParts),
    snowGeo: safeMergeGeometries(snowParts),
  };
}

export function createEnvironmentProps(isMobile: boolean, pbr: PBRMaterialLibrary): THREE.Group {
  const group = new THREE.Group();
  group.name = 'EnvironmentProps';

  const woodMat = new THREE.MeshStandardMaterial({
    map: pbr.woodAlbedoMap,
    normalMap: pbr.woodNormalMap,
    roughness: 0.86,
  });

  const ironMat = new THREE.MeshStandardMaterial({
    color: '#1b222c',
    roughness: 0.38,
    metalness: 0.82,
    envMapIntensity: 0.9,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: '#d9ac54',
    roughness: 0.26,
    metalness: 0.85,
  });

  const snowMat = new THREE.MeshStandardMaterial({
    color: '#dce9fc',
    normalMap: pbr.snowNormalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.74,
  });

  // =========================================================================
  // 1. Botanical 5-Whorl Snow-Laden Nordic Fir Forest (150 Trees = 3 Draw Calls!)
  // =========================================================================
  const pineCount = isMobile ? 86 : 132;
  const firProto = buildForestFirPrototypes();
  const forestBoughTex = createPineBoughTexture();

  const pineTrunkMat = new THREE.MeshStandardMaterial({ color: '#11261c', roughness: 0.96 });
  const pineFoliageMat = new THREE.MeshStandardMaterial({
    map: forestBoughTex,
    color: '#88b49c',
    alphaTest: 0.32,
    side: THREE.DoubleSide,
    roughness: 0.88,
  });
  const distantSnowMat = new THREE.MeshStandardMaterial({
    map: forestBoughTex,
    color: '#c8dcf8',
    alphaTest: 0.34,
    side: THREE.DoubleSide,
    roughness: 0.82,
  });

  const trunks = new THREE.InstancedMesh(firProto.trunkGeo, pineTrunkMat, pineCount);
  const foliages = new THREE.InstancedMesh(firProto.foliageGeo, pineFoliageMat, pineCount);
  const snowTops = new THREE.InstancedMesh(firProto.snowGeo, distantSnowMat, pineCount);

  const dummy = new THREE.Object3D();
  let placed = 0;
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  while (placed < pineCount) {
    const angle = rand() * Math.PI * 2;
    const dist = 14.2 + rand() * 38;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;

    // Preserve dramatic northern Aurora vista & welcoming southern entrance
    if (z < -12 && Math.abs(x + 0.5) < 7.8 && dist < 25) continue;
    if (z > 10 && Math.abs(x) < 5.5 && dist < 21) continue;
    // Keep clear of distant hillside cabins
    if (
      Math.hypot(x + 19, z + 24) < 4.5 ||
      Math.hypot(x - 18, z + 26) < 4.5 ||
      Math.hypot(x - 25, z + 11) < 4.2
    ) {
      continue;
    }

    const y = getGroundHeight(x, z) - 0.18;
    const scale = 0.72 + rand() * 1.05;

    dummy.position.set(x, y, z);
    dummy.rotation.set((rand() - 0.5) * 0.05, rand() * Math.PI * 2, (rand() - 0.5) * 0.05);
    dummy.scale.set(scale, scale * (0.88 + rand() * 0.36), scale);
    dummy.updateMatrix();

    trunks.setMatrixAt(placed, dummy.matrix);
    foliages.setMatrixAt(placed, dummy.matrix);
    snowTops.setMatrixAt(placed, dummy.matrix);
    placed++;
  }

  trunks.instanceMatrix.needsUpdate = true;
  foliages.instanceMatrix.needsUpdate = true;
  snowTops.instanceMatrix.needsUpdate = true;
  group.add(trunks, foliages, snowTops);

  // =========================================================================
  // 2. Distant Glowing Nordic Village Cabins Across the Snowy Valley Ridge!
  // =========================================================================
  const distantTimberGeos: THREE.BufferGeometry[] = [];
  const distantRoofSnowGeos: THREE.BufferGeometry[] = [];
  const distantWinGeos: THREE.BufferGeometry[] = [];

  const distantCabins = [
    { x: -19.5, z: -24.5, rot: 0.55, s: 0.86 },
    { x: 18.2, z: -26.2, rot: -0.42, s: 0.92 },
    { x: 25.5, z: -11.5, rot: -1.15, s: 0.82 },
    { x: -24.8, z: -8.2, rot: 0.98, s: 0.78 },
  ];

  for (const dc of distantCabins) {
    const dy = getGroundHeight(dc.x, dc.z) - 0.15;
    const w = 3.8 * dc.s;
    const h = 2.3 * dc.s;
    const d = 3.2 * dc.s;

    const body = new THREE.BoxGeometry(w, h, d);
    body.translate(0, h / 2, 0);
    body.rotateY(dc.rot);
    body.translate(dc.x, dy, dc.z);
    distantTimberGeos.push(body);

    for (const side of [-1, 1]) {
      const roof = new THREE.BoxGeometry(w * 0.68, 0.22 * dc.s, d + 0.5 * dc.s);
      roof.translate(side * w * 0.28, 0, 0);
      roof.rotateZ(-side * 0.68);
      roof.translate(0, h + 0.75 * dc.s, 0);
      roof.rotateY(dc.rot);
      roof.translate(dc.x, dy, dc.z);
      distantRoofSnowGeos.push(roof);
    }

    // Two cozy glowing amber windows facing the valley
    for (const wx of [-w * 0.24, w * 0.24]) {
      const win = new THREE.PlaneGeometry(0.62 * dc.s, 0.68 * dc.s);
      win.translate(wx, h * 0.55, d / 2 + 0.03);
      win.rotateY(dc.rot);
      win.translate(dc.x, dy, dc.z);
      distantWinGeos.push(win);
    }
  }

  group.add(new THREE.Mesh(safeMergeGeometries(distantTimberGeos), woodMat));
  group.add(new THREE.Mesh(safeMergeGeometries(distantRoofSnowGeos), distantSnowMat));
  group.add(
    new THREE.Mesh(
      safeMergeGeometries(distantWinGeos),
      new THREE.MeshBasicMaterial({ color: '#e89b44' })
    )
  );

  // =========================================================================
  // 3. Overhead Festive Catenary Edison String Lights Crisscrossing the Courtyard!
  // =========================================================================
  const hearthPos = LANDMARKS.fireplace;
  const hearthArchTop = new THREE.Vector3(
    hearthPos.x + Math.cos(-Math.PI * 0.4) * 2.65,
    getGroundHeight(hearthPos.x, hearthPos.z) + 3.4,
    hearthPos.z + Math.sin(-Math.PI * 0.4) * 2.65
  );

  // Tall festive timber light-mast behind signboard/tree right quadrant
  const mastX = 2.65;
  const mastZ = -3.35;
  const mastY = getGroundHeight(mastX, mastZ);
  const mastMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 4.5, 8), woodMat);
  mastMesh.position.set(mastX, mastY + 2.2, mastZ);
  mastMesh.castShadow = true;
  group.add(mastMesh);

  const lamp0Top = new THREE.Vector3(
    LANDMARKS.lamps[0].x,
    getGroundHeight(LANDMARKS.lamps[0].x, LANDMARKS.lamps[0].z) + 3.32,
    LANDMARKS.lamps[0].z
  );
  const lamp1Top = new THREE.Vector3(
    LANDMARKS.lamps[1].x,
    getGroundHeight(LANDMARKS.lamps[1].x, LANDMARKS.lamps[1].z) + 3.32,
    LANDMARKS.lamps[1].z
  );
  const cabinEaveFront = new THREE.Vector3(-4.15, getGroundHeight(-6.4, -4.3) + 3.55, -1.75);
  const cabinEaveRight = new THREE.Vector3(-3.75, getGroundHeight(-6.4, -4.3) + 3.65, -3.35);
  const mastTop = new THREE.Vector3(mastX, mastY + 4.35, mastZ);

  const stringSpans: { a: THREE.Vector3; b: THREE.Vector3; sag: number; bulbs: number }[] = [
    { a: lamp0Top, b: cabinEaveFront, sag: 0.62, bulbs: 16 },
    { a: cabinEaveRight, b: mastTop, sag: 0.72, bulbs: 18 },
    { a: mastTop, b: hearthArchTop, sag: 0.55, bulbs: 14 },
    { a: lamp1Top, b: hearthArchTop, sag: 0.68, bulbs: 18 },
  ];

  const cableGeos: THREE.BufferGeometry[] = [];
  const festoonBulbPositions: THREE.Vector3[] = [];

  for (const span of stringSpans) {
    const pts: THREE.Vector3[] = [];
    const segs = 24;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = new THREE.Vector3().lerpVectors(span.a, span.b, t);
      // True parabolic catenary sag
      p.y -= 4 * t * (1 - t) * span.sag;
      pts.push(p);
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    cableGeos.push(new THREE.TubeGeometry(curve, 24, 0.012, 5, false));

    for (let b = 1; b < span.bulbs; b++) {
      const u = b / span.bulbs;
      const bp = curve.getPoint(u);
      bp.y -= 0.055;
      festoonBulbPositions.push(bp);
    }
  }

  group.add(
    new THREE.Mesh(
      safeMergeGeometries(cableGeos),
      new THREE.MeshStandardMaterial({ color: '#171b22', roughness: 0.85 })
    )
  );

  const festoonBulbGeo = new THREE.SphereGeometry(0.045, 8, 8);
  festoonBulbGeo.scale(0.85, 1.35, 0.85);
  const festoonInst = new THREE.InstancedMesh(
    festoonBulbGeo,
    new THREE.MeshBasicMaterial({ color: '#ffe094' }),
    festoonBulbPositions.length
  );
  const festoonHaloPos = new Float32Array(festoonBulbPositions.length * 3);

  festoonBulbPositions.forEach((bp, i) => {
    dummy.position.copy(bp);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    festoonInst.setMatrixAt(i, dummy.matrix);

    festoonHaloPos[i * 3] = bp.x;
    festoonHaloPos[i * 3 + 1] = bp.y;
    festoonHaloPos[i * 3 + 2] = bp.z;
  });
  festoonInst.instanceMatrix.needsUpdate = true;
  group.add(festoonInst);

  const festoonHaloGeo = new THREE.BufferGeometry();
  festoonHaloGeo.setAttribute('position', new THREE.BufferAttribute(festoonHaloPos, 3));
  group.add(
    new THREE.Points(
      festoonHaloGeo,
      new THREE.PointsMaterial({
        map: pbr.warmGlowTex,
        color: '#ffbe5c',
        size: 0.42,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    )
  );

  // =========================================================================
  // 4. Ornate Wrought-Iron & Brass Carriage Street Lamps + Volumetric Light Shafts
  // =========================================================================
  const lampGlassMat = new THREE.MeshBasicMaterial({ color: '#ffe5a3' });
  LANDMARKS.lamps.forEach((lp) => {
    const lamp = new THREE.Group();
    const y = getGroundHeight(lp.x, lp.z);
    lamp.position.set(lp.x, y - 0.04, lp.z);

    const ironParts: THREE.BufferGeometry[] = [];
    const plinth = new THREE.CylinderGeometry(0.15, 0.24, 0.52, 8);
    plinth.translate(0, 0.26, 0);
    ironParts.push(plinth);

    const moulding = new THREE.TorusGeometry(0.14, 0.03, 8, 14);
    moulding.rotateX(Math.PI / 2);
    moulding.translate(0, 0.52, 0);
    ironParts.push(moulding);

    const pole = new THREE.CylinderGeometry(0.052, 0.082, 2.75, 10);
    pole.translate(0, 1.88, 0);
    ironParts.push(pole);

    const crossBar = new THREE.BoxGeometry(0.46, 0.045, 0.045);
    crossBar.translate(0, 3.05, 0);
    ironParts.push(crossBar);

    // 6-cage mullions around lantern glass
    for (let c = 0; c < 6; c++) {
      const ang = (c / 6) * Math.PI * 2;
      const strut = new THREE.CylinderGeometry(0.012, 0.012, 0.46, 5);
      strut.translate(Math.cos(ang) * 0.2, 3.45, Math.sin(ang) * 0.2);
      ironParts.push(strut);
    }

    const cap = new THREE.ConeGeometry(0.32, 0.26, 6);
    cap.translate(0, 3.8, 0);
    ironParts.push(cap);

    const ironMesh = new THREE.Mesh(safeMergeGeometries(ironParts), ironMat);
    ironMesh.castShadow = true;

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), brassMat);
    finial.position.y = 3.95;

    const lanternHead = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.14, 0.44, 6),
      lampGlassMat
    );
    lanternHead.position.y = 3.45;

    const snowCap = new THREE.Mesh(new THREE.ConeGeometry(0.29, 0.14, 6), snowMat);
    snowCap.position.y = 3.88;

    const lampLight = new THREE.PointLight('#ffb75e', 10.5, 13.5, 1.65);
    lampLight.position.set(0, 3.4, 0);

    // Subtle volumetric downward atmospheric light cone illuminating falling snow!
    const lightCone = createVolumetricLightBeam(0.18, 1.75, 3.3, '#ffbe66', 0.085);
    lightCone.position.set(0, 3.35, 0);

    lamp.add(ironMesh, finial, lanternHead, snowCap, lampLight, lightCone);
    group.add(lamp);
  });

  // =========================================================================
  // 5. Split-Rail Snow-Dusted Timber Fence & Gateway Posts (Merged = 2 Draw Calls!)
  // =========================================================================
  const fenceWoodGeos: THREE.BufferGeometry[] = [];
  const fenceSnowGeos: THREE.BufferGeometry[] = [];

  function buildFenceRun(x0: number, z0: number, x1: number, z1: number, posts: number) {
    for (let i = 0; i <= posts; i++) {
      const t = i / posts;
      const x = x0 + (x1 - x0) * t;
      const z = z0 + (z1 - z0) * t;
      const y = getGroundHeight(x, z);

      const post = new THREE.CylinderGeometry(0.08, 0.095, 1.12, 8);
      post.translate(x, y + 0.5, z);
      fenceWoodGeos.push(post);

      const pSnow = new THREE.SphereGeometry(0.105, 8, 6);
      pSnow.scale(1, 0.52, 1);
      pSnow.translate(x, y + 1.07, z);
      fenceSnowGeos.push(pSnow);

      if (i < posts) {
        const nx = x0 + (x1 - x0) * ((i + 1) / posts);
        const nz = z0 + (z1 - z0) * ((i + 1) / posts);
        const ny = getGroundHeight(nx, nz);
        const mx = (x + nx) / 2;
        const mz = (z + nz) / 2;
        const my = (y + ny) / 2;
        const len = Math.hypot(nx - x, nz - z);
        const angle = Math.atan2(nx - x, nz - z);

        for (const railY of [0.42, 0.8]) {
          const rail = new THREE.CylinderGeometry(0.045, 0.048, len, 7);
          rail.rotateX(Math.PI / 2);
          rail.rotateY(angle);
          rail.translate(mx, my + railY, mz);
          fenceWoodGeos.push(rail);
        }
      }
    }
  }

  buildFenceRun(-11.0, 6.0, -3.5, 8.8, 4);
  buildFenceRun(3.5, 8.8, 11.0, 6.0, 4);

  for (const gx of [-3.5, 3.5]) {
    const gy = getGroundHeight(gx, 8.8);
    const pillar = new THREE.BoxGeometry(0.26, 1.72, 0.26);
    pillar.translate(gx, gy + 0.84, 8.8);
    fenceWoodGeos.push(pillar);

    const miniLamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 10, 10),
      new THREE.MeshBasicMaterial({ color: '#ffdd8c' })
    );
    miniLamp.position.set(gx, gy + 1.82, 8.8);
    group.add(miniLamp);
  }

  const fenceMesh = new THREE.Mesh(safeMergeGeometries(fenceWoodGeos), woodMat);
  fenceMesh.castShadow = true;
  group.add(fenceMesh);
  group.add(new THREE.Mesh(safeMergeGeometries(fenceSnowGeos), snowMat));

  // =========================================================================
  // 6. Sculpted Hand-Packed PBR Snowman with Knit Scarf & Handheld Brass Lantern!
  // =========================================================================
  const smPos = LANDMARKS.snowman;
  const smGroup = new THREE.Group();
  smGroup.position.set(smPos.x, getGroundHeight(smPos.x, smPos.z) - 0.05, smPos.z);
  smGroup.rotation.y = 0.78;

  const smSnowMat = new THREE.MeshStandardMaterial({
    color: '#e5f0ff',
    normalMap: pbr.snowNormalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.76,
  });
  const coalMat = new THREE.MeshStandardMaterial({ color: '#1b1d24', roughness: 0.85 });
  const scarfMat = new THREE.MeshStandardMaterial({
    color: '#b81d2f',
    normalMap: pbr.knitNormalMap,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.9,
  });

  // Organically lumpy hand-rolled snowballs (not perfect CAD spheres!)
  function makePackedSnowball(radius: number, seedVal: number): THREE.BufferGeometry {
    const g = new THREE.SphereGeometry(radius, 20, 16);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const lump =
        1.0 +
        Math.sin(vx * 7.5 + seedVal) * 0.035 +
        Math.cos(vy * 8.2 - vz * 6.4) * 0.03;
      pos.setXYZ(i, vx * lump, vy * 0.94 * lump, vz * lump);
    }
    g.computeVertexNormals();
    return g;
  }

  const sb1 = makePackedSnowball(0.58, 1.1);
  sb1.translate(0, 0.48, 0);
  const sb2 = makePackedSnowball(0.42, 3.7);
  sb2.translate(0, 1.18, 0);
  const sb3 = makePackedSnowball(0.29, 6.2);
  sb3.translate(0, 1.72, 0);
  const smBody = new THREE.Mesh(safeMergeGeometries([sb1, sb2, sb3]), smSnowMat);
  smBody.castShadow = true;
  smBody.receiveShadow = true;
  smGroup.add(smBody);

  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.048, 0.27, 10),
    new THREE.MeshStandardMaterial({ color: '#e8681a', roughness: 0.62 })
  );
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 1.72, 0.35);
  smGroup.add(nose);

  const coalGeos: THREE.BufferGeometry[] = [];
  for (const ex of [-0.095, 0.095]) {
    const eye = new THREE.DodecahedronGeometry(0.032, 0);
    eye.translate(ex, 1.78, 0.26);
    coalGeos.push(eye);
  }
  // Cheerful coal smile dots
  for (let s = -2; s <= 2; s++) {
    const dot = new THREE.DodecahedronGeometry(0.018, 0);
    dot.translate(s * 0.042, 1.63 + Math.abs(s) * 0.014, 0.27);
    coalGeos.push(dot);
  }
  for (const by of [1.05, 1.21, 1.35]) {
    const btn = new THREE.DodecahedronGeometry(0.036, 0);
    btn.translate(0, by, 0.41);
    coalGeos.push(btn);
  }
  // Classic felt stovepipe hat
  const hatBrim = new THREE.CylinderGeometry(0.34, 0.34, 0.04, 18);
  hatBrim.translate(0, 1.97, 0);
  const hatCrown = new THREE.CylinderGeometry(0.22, 0.23, 0.36, 18);
  hatCrown.translate(0, 2.15, 0);
  coalGeos.push(hatBrim, hatCrown);
  smGroup.add(new THREE.Mesh(safeMergeGeometries(coalGeos), coalMat));

  const scarfRing = new THREE.TorusGeometry(0.28, 0.072, 10, 20);
  scarfRing.rotateX(Math.PI / 2);
  scarfRing.translate(0, 1.48, 0);
  const scarfTail = new THREE.BoxGeometry(0.12, 0.46, 0.055);
  scarfTail.rotateZ(-0.22);
  scarfTail.translate(0.2, 1.24, 0.27);
  const hatBand = new THREE.CylinderGeometry(0.235, 0.235, 0.07, 18);
  hatBand.translate(0, 2.03, 0);
  smGroup.add(new THREE.Mesh(safeMergeGeometries([scarfRing, scarfTail, hatBand]), scarfMat));

  // Forked Twig Arms + Cute Mini Brass Lantern Held by Snowman!
  const armL = new THREE.CylinderGeometry(0.02, 0.03, 0.68, 6);
  armL.rotateZ(1.12);
  armL.translate(-0.58, 1.28, 0.06);
  const armR = new THREE.CylinderGeometry(0.02, 0.03, 0.72, 6);
  armR.rotateZ(-1.05);
  armR.translate(0.58, 1.32, 0.12);
  smGroup.add(new THREE.Mesh(safeMergeGeometries([armL, armR]), woodMat));

  // Tiny glowing lantern dangling from right twig hand
  const handLantern = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.055, 0.14, 6),
    lampGlassMat
  );
  handLantern.position.set(0.86, 1.34, 0.15);
  const handLanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.07, 6), brassMat);
  handLanternCap.position.set(0.86, 1.44, 0.15);
  const smLight = new THREE.PointLight('#ffb85c', 2.2, 4.2, 1.8);
  smLight.position.set(0.86, 1.34, 0.2);
  smGroup.add(handLantern, handLanternCap, smLight);

  group.add(smGroup);

  // =========================================================================
  // 7. Natural Sculpted River-Stone Flagstones Embedded in Snow (1 Draw Call!)
  // =========================================================================
  const stonePathMat = new THREE.MeshStandardMaterial({
    map: pbr.stoneAlbedoMap,
    normalMap: pbr.stoneNormalMap,
    roughness: 0.88,
  });
  const stoneCoords: [number, number][] = [
    [0.55, 8.1],
    [0.65, 6.95],
    [0.52, 5.8],
    [0.62, 4.68],
    [0.45, 3.55],
    [0.32, 2.48],
    [-0.95, 1.35],
    [-2.05, 0.72],
    [-3.15, -0.05],
    [1.45, 2.05],
    [2.65, 1.85],
    [3.85, 1.05],
  ];
  const pathStoneGeos: THREE.BufferGeometry[] = [];
  for (let idx = 0; idx < stoneCoords.length; idx++) {
    const [sx, sz] = stoneCoords[idx];
    const sy = getGroundHeight(sx, sz);
    // Flattened organic river boulder instead of sharp polygon poker chip!
    const g = new THREE.SphereGeometry(0.38, 12, 8);
    const gp = g.attributes.position;
    for (let i = 0; i < gp.count; i++) {
      const vx = gp.getX(i);
      const vy = gp.getY(i);
      const vz = gp.getZ(i);
      const ir = 1 + Math.sin(vx * 6 + idx * 2.1) * 0.14 + Math.cos(vz * 7 - idx) * 0.12;
      gp.setXYZ(i, vx * ir * 1.15, vy * 0.16, vz * ir * 0.88);
    }
    g.computeVertexNormals();
    g.rotateY(sx * 1.3 + sz);
    g.translate(sx, sy + 0.012, sz);
    pathStoneGeos.push(g);
  }
  const mergedPath = new THREE.Mesh(safeMergeGeometries(pathStoneGeos), stonePathMat);
  mergedPath.receiveShadow = true;
  group.add(mergedPath);

  return group;
}
