import * as THREE from 'three';
import { GreetingData, LANDMARKS } from '../config/sceneConfig';
import { getGroundHeight } from './createSnowGround';
import { PBRMaterialLibrary, safeMergeGeometries } from './pbrStudio';

export interface GreetingCardSystem {
  group: THREE.Group;
  interactiveMeshes: THREE.Object3D[];
  updateGreeting: (greeting: GreetingData) => void;
  update: (elapsed: number, delta: number) => void;
}

function wrapMultilineText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const tokens = para.match(/[A-Za-z0-9._-]+|\s+|./gu) ?? [];
    let current = '';
    for (const token of tokens) {
      const test = current + token;
      if (ctx.measureText(test).width > maxWidth && current.trim().length > 0) {
        lines.push(current.trimEnd());
        current = token.trimStart();
        if (lines.length >= maxLines) return lines;
      } else {
        current = test;
      }
    }
    if (current.trim().length > 0) {
      lines.push(current.trimEnd());
      if (lines.length >= maxLines) return lines;
    }
  }
  return lines;
}

function renderGreetingTextures(
  greeting: GreetingData,
  colorCanvas: HTMLCanvasElement,
  emissiveCanvas: HTMLCanvasElement
) {
  const w = colorCanvas.width;
  const h = colorCanvas.height;
  const ctx = colorCanvas.getContext('2d')!;
  const eCtx = emissiveCanvas.getContext('2d')!;

  const bgGrad = ctx.createLinearGradient(0, 0, w, h);
  bgGrad.addColorStop(0, '#0a1f2b');
  bgGrad.addColorStop(0.5, '#112c38');
  bgGrad.addColorStop(1, '#19162c');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  eCtx.fillStyle = '#050a0f';
  eCtx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(w / 2, h * 0.45, 40, w / 2, h * 0.45, w * 0.52);
  glow.addColorStop(0, 'rgba(255, 206, 120, 0.15)');
  glow.addColorStop(1, 'rgba(255, 206, 120, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  const drawDecorations = (c: CanvasRenderingContext2D, isEmissive: boolean) => {
    c.save();
    c.strokeStyle = isEmissive ? '#b88a35' : '#efc66e';
    c.lineWidth = 6;
    c.strokeRect(26, 26, w - 52, h - 52);

    c.strokeStyle = isEmissive ? 'rgba(184,138,53,0.42)' : 'rgba(239,198,110,0.52)';
    c.lineWidth = 2;
    c.strokeRect(42, 42, w - 84, h - 84);

    const drawStarMark = (cx: number, cy: number, r: number) => {
      c.save();
      c.translate(cx, cy);
      c.strokeStyle = isEmissive ? '#d8aa4a' : '#f8d988';
      c.lineWidth = 2.8;
      for (let i = 0; i < 4; i++) {
        c.beginPath();
        c.moveTo(-r, 0);
        c.lineTo(r, 0);
        c.stroke();
        c.rotate(Math.PI / 4);
      }
      c.restore();
    };
    drawStarMark(72, 72, 14);
    drawStarMark(w - 72, 72, 14);
    drawStarMark(72, h - 72, 14);
    drawStarMark(w - 72, h - 72, 14);

    c.fillStyle = isEmissive ? '#c49642' : '#e6bf6b';
    c.font = '600 26px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
    c.textAlign = 'center';
    c.fillText('✦  MERRY CHRISTMAS · 2026  ✦', w / 2, 102);

    c.fillStyle = isEmissive ? '#f5d484' : '#fff0c8';
    c.font = '700 56px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
    c.textAlign = 'center';
    c.shadowColor = 'rgba(255, 190, 80, 0.35)';
    c.shadowBlur = isEmissive ? 6 : 12;
    c.fillText(`To · ${greeting.to}`, w / 2, 188);
    c.shadowBlur = 0;

    c.strokeStyle = isEmissive ? 'rgba(220, 178, 92, 0.45)' : 'rgba(244, 207, 122, 0.6)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(w * 0.24, 222);
    c.lineTo(w * 0.76, 222);
    c.stroke();

    const msgFontSize = greeting.msg.length > 26 ? 40 : 48;
    c.font = `600 ${msgFontSize}px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`;
    const lines = wrapMultilineText(c, greeting.msg, w - 190, 4);
    const lineHeight = msgFontSize * 1.48;
    const totalH = lines.length * lineHeight;
    let startY = 242 + (248 - totalH) / 2 + msgFontSize * 0.85;

    c.fillStyle = isEmissive ? '#f2cc78' : '#fff8e8';
    c.shadowColor = 'rgba(255, 178, 70, 0.32)';
    c.shadowBlur = isEmissive ? 5 : 10;
    for (const line of lines) {
      c.fillText(line, w / 2, startY);
      startY += lineHeight;
    }
    c.shadowBlur = 0;

    c.fillStyle = isEmissive ? '#c89b48' : '#f2ce7c';
    c.font = '500 32px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
    c.textAlign = 'right';
    c.fillText(`— ${greeting.from}`, w - 122, h - 76);
    c.restore();
  };

  drawDecorations(ctx, false);
  drawDecorations(eCtx, true);
}

export function createGreetingCard(
  initialGreeting: GreetingData,
  pbr: PBRMaterialLibrary
): GreetingCardSystem {
  const group = new THREE.Group();
  group.name = 'GreetingCardSystem';
  const interactiveMeshes: THREE.Object3D[] = [];

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 1024;
  colorCanvas.height = 640;

  const emissiveCanvas = document.createElement('canvas');
  emissiveCanvas.width = 1024;
  emissiveCanvas.height = 640;

  renderGreetingTextures(initialGreeting, colorCanvas, emissiveCanvas);

  const colorTex = new THREE.CanvasTexture(colorCanvas);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.anisotropy = 8;

  const emissiveTex = new THREE.CanvasTexture(emissiveCanvas);
  emissiveTex.colorSpace = THREE.SRGBColorSpace;
  emissiveTex.anisotropy = 8;

  const boardFaceMat = new THREE.MeshStandardMaterial({
    map: colorTex,
    emissive: new THREE.Color('#ffd078'),
    emissiveMap: emissiveTex,
    emissiveIntensity: 0.62,
    roughness: 0.92,
    metalness: 0.0,
  });

  const timberMat = new THREE.MeshStandardMaterial({
    map: pbr.woodAlbedoMap,
    normalMap: pbr.woodNormalMap,
    roughness: 0.82,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: '#e0b354',
    roughness: 0.25,
    metalness: 0.85,
    envMapIntensity: 1.2,
  });
  const snowMat = new THREE.MeshStandardMaterial({
    color: '#d4e4fa',
    normalMap: pbr.snowNormalMap,
    roughness: 0.78,
  });

  // =========================================================================
  // PROP A: Carved Nordic Timber Glowing Signboard with Evergreen Garland
  // =========================================================================
  const signPos = LANDMARKS.signboard;
  const signGroup = new THREE.Group();
  signGroup.position.set(signPos.x, getGroundHeight(signPos.x, signPos.z) - 0.04, signPos.z);
  signGroup.rotation.y = -0.32;

  const signTimberGeos: THREE.BufferGeometry[] = [];
  for (const px of [-0.96, 0.96]) {
    const post = new THREE.CylinderGeometry(0.08, 0.095, 2.34, 10);
    post.translate(px, 1.15, 0);
    signTimberGeos.push(post);

    // Carved post base plinth
    const base = new THREE.BoxGeometry(0.24, 0.22, 0.24);
    base.translate(px, 0.11, 0);
    signTimberGeos.push(base);
  }

  const boardW = 1.84;
  const boardH = 1.15;
  const boardBack = new THREE.BoxGeometry(boardW + 0.16, boardH + 0.16, 0.13);
  boardBack.translate(0, 1.48, 0);
  signTimberGeos.push(boardBack);

  const hoodBack = new THREE.BoxGeometry(boardW + 0.4, 0.11, 0.5);
  hoodBack.rotateX(0.2);
  hoodBack.translate(0, 2.21, 0.04);
  signTimberGeos.push(hoodBack);

  const signTimberMesh = new THREE.Mesh(safeMergeGeometries(signTimberGeos), timberMat);
  signTimberMesh.castShadow = true;
  signTimberMesh.receiveShadow = true;
  signGroup.add(signTimberMesh);

  // Brass corner brackets framing signboard
  const bracketGeos: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const br = new THREE.BoxGeometry(0.12, 0.12, 0.145);
      br.translate(sx * (boardW / 2 + 0.03), 1.48 + sy * (boardH / 2 + 0.03), 0);
      bracketGeos.push(br);
    }
  }
  signGroup.add(new THREE.Mesh(safeMergeGeometries(bracketGeos), goldTrimMat));

  // Evergreen spruce garland swag tucked along top of signboard + holly berries
  const garlandCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.92, 2.11, 0.12),
    new THREE.Vector3(-0.45, 2.02, 0.14),
    new THREE.Vector3(0, 2.1, 0.13),
    new THREE.Vector3(0.45, 2.02, 0.14),
    new THREE.Vector3(0.92, 2.11, 0.12),
  ]);
  signGroup.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(garlandCurve, 24, 0.048, 7, false),
      new THREE.MeshStandardMaterial({ color: '#164d2b', roughness: 0.88 })
    )
  );

  const signFace = new THREE.Mesh(new THREE.PlaneGeometry(boardW, boardH), boardFaceMat);
  signFace.position.set(0, 1.48, 0.072);
  signFace.userData.interactive = 'signboard';
  signGroup.add(signFace);
  interactiveMeshes.push(signFace);

  const hoodSnow = new THREE.Mesh(new THREE.BoxGeometry(boardW + 0.44, 0.13, 0.52), snowMat);
  hoodSnow.position.set(0, 2.29, 0.04);
  hoodSnow.rotation.x = 0.2;
  signGroup.add(hoodSnow);

  const marqueeMat = new THREE.MeshBasicMaterial({ color: '#f7cc74' });
  const marqueeGeo = new THREE.SphereGeometry(0.03, 8, 8);
  for (let i = -3; i <= 3; i++) {
    const bulb = new THREE.Mesh(marqueeGeo, marqueeMat);
    bulb.position.set(i * 0.25, 2.12, 0.21);
    signGroup.add(bulb);
  }

  const signLight = new THREE.PointLight('#ffb75c', 1.85, 4.6, 1.8);
  signLight.position.set(0, 2.38, 0.92);
  signGroup.add(signLight);

  group.add(signGroup);

  // =========================================================================
  // PROP B: 3D Gold-Foiled Folding Greeting Card on PBR Timber Table + Rising Steam
  // =========================================================================
  const tablePos = LANDMARKS.cardTable;
  const tableGroup = new THREE.Group();
  tableGroup.position.set(tablePos.x, getGroundHeight(tablePos.x, tablePos.z) - 0.03, tablePos.z);
  tableGroup.rotation.y = -0.66;

  const tabletop = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.61, 0.09, 20), timberMat);
  tabletop.position.y = 0.78;
  tabletop.castShadow = true;
  tabletop.receiveShadow = true;
  tableGroup.add(tabletop);

  // Cozy crimson knit table runner cloth across center of table
  const runner = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.014, 1.16),
    new THREE.MeshStandardMaterial({
      color: '#8c1a29',
      normalMap: pbr.knitNormalMap,
      roughness: 0.92,
    })
  );
  runner.position.y = 0.828;
  tableGroup.add(runner);

  const tablePedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.2, 0.78, 12), timberMat);
  tablePedestal.position.y = 0.39;
  tablePedestal.castShadow = true;
  tableGroup.add(tablePedestal);

  // Folding 3D Gold-Foiled Tent Card
  const cardW = 0.6;
  const cardH = 0.375;
  const cardGroup = new THREE.Group();
  cardGroup.position.set(0.0, 0.835, -0.02);

  const cardFrontFrame = new THREE.Mesh(
    new THREE.BoxGeometry(cardW + 0.026, cardH + 0.026, 0.018),
    goldTrimMat
  );
  cardFrontFrame.position.set(0, cardH * 0.48, 0.068);
  cardFrontFrame.rotation.x = -0.22;
  cardFrontFrame.castShadow = true;

  const cardFrontFace = new THREE.Mesh(new THREE.PlaneGeometry(cardW, cardH), boardFaceMat);
  cardFrontFace.position.set(0, cardH * 0.48, 0.08);
  cardFrontFace.rotation.x = -0.22;
  cardFrontFace.userData.interactive = 'greeting-card';
  interactiveMeshes.push(cardFrontFace);

  const cardRearWing = new THREE.Mesh(
    new THREE.BoxGeometry(cardW + 0.02, cardH + 0.02, 0.014),
    new THREE.MeshStandardMaterial({ color: '#142c38', roughness: 0.78 })
  );
  cardRearWing.position.set(0, cardH * 0.48, -0.072);
  cardRearWing.rotation.x = 0.22;

  cardGroup.add(cardFrontFrame, cardFrontFace, cardRearWing);
  tableGroup.add(cardGroup);

  // Glazed Ceramic Hot-Cocoa Mug + Marshmallows + Rising Warm Vapor Wisps!
  const mugGroup = new THREE.Group();
  mugGroup.position.set(0.39, 0.832, 0.16);
  const mugMat = new THREE.MeshPhysicalMaterial({
    color: '#b41f30',
    roughness: 0.18,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });
  const mugInnerMat = new THREE.MeshStandardMaterial({
    color: '#efe5d6',
    roughness: 0.35,
    side: THREE.BackSide,
  });

  const mugOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.14, 18, 1, true), mugMat);
  mugOuter.position.y = 0.07;
  mugOuter.castShadow = true;

  const mugInner = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.054, 0.135, 18, 1, true), mugInnerMat);
  mugInner.position.y = 0.07;

  const mugLip = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.006, 8, 22), mugMat);
  mugLip.rotation.x = Math.PI / 2;
  mugLip.position.y = 0.14;

  const mugBottom = new THREE.Mesh(new THREE.CircleGeometry(0.06, 18), mugMat);
  mugBottom.rotation.x = Math.PI / 2;
  mugBottom.position.y = 0.002;

  const cocoaSurface = new THREE.Mesh(
    new THREE.CircleGeometry(0.061, 18),
    new THREE.MeshStandardMaterial({
      color: '#2b1206',
      roughness: 0.46,
      metalness: 0.02,
      envMapIntensity: 0.15,
    })
  );
  cocoaSurface.rotation.x = -Math.PI / 2;
  cocoaSurface.position.y = 0.118;

  const marshMat = new THREE.MeshStandardMaterial({ color: '#fff8ec', roughness: 0.85 });
  const marshGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.016, 10);
  const marshCoords: [number, number, number][] = [
    [-0.018, 0.123, -0.01],
    [0.02, 0.122, 0.012],
    [-0.004, 0.124, 0.022],
  ];
  for (const [mx, my, mz] of marshCoords) {
    const m = new THREE.Mesh(marshGeo, marshMat);
    m.position.set(mx, my, mz);
    m.rotation.set(0.18, mx * 20, -0.14);
    mugGroup.add(m);
  }

  const mugHandle = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.011, 8, 16), mugMat);
  mugHandle.position.set(0.072, 0.072, 0);
  mugGroup.add(mugOuter, mugInner, mugLip, mugBottom, cocoaSurface, mugHandle);

  // Delicate rising steam wisps above hot cocoa
  interface SteamWisp {
    sprite: THREE.Sprite;
    age: number;
  }
  const steamWisps: SteamWisp[] = [];
  for (let i = 0; i < 4; i++) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: pbr.mistCloudTex,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      })
    );
    mugGroup.add(sp);
    steamWisps.push({ sprite: sp, age: i * 0.65 });
  }

  tableGroup.add(mugGroup);

  // Brass Hurricane Candle Holder Positioned Cleanly to the Left
  const candleBase = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.082, 0.032, 16), goldTrimMat);
  candleBase.position.set(-0.44, 0.848, 0.18);

  const candleBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.038, 0.12, 14),
    new THREE.MeshStandardMaterial({ color: '#e8dcc4', roughness: 0.78 })
  );
  candleBody.position.set(-0.44, 0.918, 0.18);

  // Subtle glass hurricane chimney cylinder around candle flame
  const glassChimney = new THREE.Mesh(
    new THREE.CylinderGeometry(0.058, 0.052, 0.18, 16, 1, true),
    new THREE.MeshPhysicalMaterial({
      color: '#fff6e5',
      roughness: 0.08,
      transmission: 0.8,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
    })
  );
  glassChimney.position.set(-0.44, 0.95, 0.18);

  const candleFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.017, 0.052, 8),
    new THREE.MeshBasicMaterial({ color: '#ffbb4d' })
  );
  candleFlame.position.set(-0.44, 1.0, 0.18);

  const tableCandleLight = new THREE.PointLight('#ff9f40', 1.35, 3.2, 1.9);
  tableCandleLight.position.set(-0.46, 1.09, 0.26);

  tableGroup.add(candleBase, candleBody, glassChimney, candleFlame, tableCandleLight);
  group.add(tableGroup);

  function updateGreeting(greeting: GreetingData) {
    renderGreetingTextures(greeting, colorCanvas, emissiveCanvas);
    colorTex.needsUpdate = true;
    emissiveTex.needsUpdate = true;
  }

  function update(elapsed: number, delta: number) {
    const candleFlicker = 1.0 + Math.sin(elapsed * 9.5) * 0.07 + Math.cos(elapsed * 15.2) * 0.04;
    tableCandleLight.intensity = 1.3 * candleFlicker;
    candleFlame.scale.set(1.0, candleFlicker, 1.0);

    for (const w of steamWisps) {
      w.age = (w.age + delta * 0.55) % 2.6;
      const t = w.age / 2.6;
      w.sprite.position.set(
        Math.sin(elapsed * 1.8 + w.age * 3) * 0.025,
        0.14 + t * 0.24,
        Math.cos(elapsed * 1.5 + w.age * 2) * 0.02
      );
      const s = 0.06 + t * 0.13;
      w.sprite.scale.set(s, s * 1.15, 1);
      (w.sprite.material as THREE.SpriteMaterial).opacity = Math.sin(t * Math.PI) * 0.24;
    }
  }

  return { group, interactiveMeshes, updateGreeting, update };
}
