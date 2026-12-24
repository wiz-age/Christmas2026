import './style.css';
import * as THREE from 'three';
import {
  GreetingData,
  isMobileDevice,
  parseBootOptions,
} from './config/sceneConfig';
import { createPBRMaterialLibrary } from './scene/pbrStudio';
import { createSkyAndAurora } from './scene/createSkyAndAurora';
import { createSnowGround } from './scene/createSnowGround';
import { createCabin } from './scene/createCabin';
import { createChristmasTree } from './scene/createChristmasTree';
import { createFireplace } from './scene/createFireplace';
import { createEnvironmentProps } from './scene/createEnvironmentProps';
import { createGreetingCard } from './scene/createGreetingCard';
import { createSnowfall } from './effects/createSnowfall';
import { createPostProcessing } from './effects/createPostProcessing';
import { SoundscapeEngine } from './systems/SoundscapeEngine';
import { PlayerController } from './systems/PlayerController';
import { exportChristmasPostcard } from './systems/PostcardExporter';
import { createUI } from './ui/createUI';

declare global {
  interface Window {
    __CHRISTMAS_DEBUG__?: {
      goToPreset: (id: string) => void;
      stampDemoTrail: () => void;
      updateGreeting: (g: GreetingData) => void;
      getStats: () => { fps: number; drawCalls: number; triangles: number; isMobile: boolean };
    };
  }
}

function bootstrap() {
  const boot = parseBootOptions();
  const isMobile = isMobileDevice();
  let currentGreeting: GreetingData = { ...boot.greeting };

  const canvas = document.getElementById('scene-canvas') as HTMLCanvasElement;
  const uiRoot = document.getElementById('ui-root') as HTMLElement;

  // 1. Renderer configured for photoreal filmic contrast + mobile smoothness
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !isMobile,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.35 : 1.6));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = isMobile ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  // 2. Procedural PBR Material & Arctic PMREM Environment Lighting Studio
  const pbr = createPBRMaterialLibrary(renderer);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#061020');
  scene.fog = new THREE.FogExp2('#0b1a33', 0.0155);
  scene.environment = pbr.envMap;
  scene.environmentIntensity = 0.85;

  const camera = new THREE.PerspectiveCamera(
    52,
    window.innerWidth / window.innerHeight,
    0.1,
    180
  );

  // 3. Cold Moonlight vs. Warm Scene Lights Balance
  const hemiLight = new THREE.HemisphereLight('#5c89cc', '#162236', 0.55);
  scene.add(hemiLight);

  const moonLight = new THREE.DirectionalLight('#a4c8ff', 1.25);
  moonLight.position.set(16, 23, -24);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
  moonLight.shadow.camera.near = 2;
  moonLight.shadow.camera.far = 68;
  const shadowSpan = 18;
  moonLight.shadow.camera.left = -shadowSpan;
  moonLight.shadow.camera.right = shadowSpan;
  moonLight.shadow.camera.top = shadowSpan;
  moonLight.shadow.camera.bottom = -shadowSpan;
  moonLight.shadow.bias = -0.0005;
  scene.add(moonLight);

  const fillLight = new THREE.DirectionalLight('#4a72b0', 0.32);
  fillLight.position.set(-8, 10, 18);
  scene.add(fillLight);

  // 4. Assemble High-Detail Nordic Aurora Christmas Village Modules
  const skyAurora = createSkyAndAurora(isMobile);
  scene.add(skyAurora.group);

  const snowGround = createSnowGround(isMobile, pbr);
  scene.add(snowGround.group);

  const cabin = createCabin(pbr);
  scene.add(cabin.group);

  const tree = createChristmasTree(isMobile, pbr);
  scene.add(tree.group);

  const fireplace = createFireplace(isMobile, pbr);
  scene.add(fireplace.group);

  const envProps = createEnvironmentProps(isMobile, pbr);
  scene.add(envProps);

  const greetingCard = createGreetingCard(currentGreeting, pbr);
  scene.add(greetingCard.group);

  const snowfall = createSnowfall(isMobile, pbr);
  scene.add(snowfall.group);

  // 5. Post-Processing Bloom + Filmic Color Grading Pipeline
  const postProc = createPostProcessing(renderer, scene, camera, isMobile);

  // 6. Soundscape & First-Person / Preset Camera Controller
  const soundscape = new SoundscapeEngine();

  let ui: ReturnType<typeof createUI>;

  const controller = new PlayerController(
    camera,
    canvas,
    greetingCard.interactiveMeshes,
    {
      onStep: (x, z, heading, isLeft) => {
        snowGround.stampFootprint(x, z, heading, isLeft);
        soundscape.playStepCrunch();
      },
      onInspectProp: (propId) => {
        if (propId === 'greeting-card') {
          controller.goToPreset('card');
          ui.showToast('正在查看壁炉烫金贺卡 · 可点击右上角定制内容');
        } else if (propId === 'signboard') {
          controller.goToPreset('tree');
          ui.showToast('点击右上角「写贺卡送朋友」，可实时修改灯牌祝福');
        }
      },
      onModeChange: (mode, presetId) => {
        ui?.setActiveState(mode, presetId);
      },
    }
  );

  snowGround.stampDemoTrail();

  // 7. Wire Interactive UI
  const clock = new THREE.Clock();

  ui = createUI(uiRoot, currentGreeting, isMobile, boot.hideUI, {
    onEnterScene: () => {
      soundscape.unlock();
      controller.goToPreset('overview');
    },
    onSelectPreset: (presetId) => {
      soundscape.unlock();
      controller.goToPreset(presetId);
    },
    onStartFreeWalk: () => {
      soundscape.unlock();
      controller.startWalking();
    },
    onToggleMute: () => {
      soundscape.unlock();
      return soundscape.toggleMute();
    },
    onUpdateGreeting: (g) => {
      currentGreeting = { ...g };
      greetingCard.updateGreeting(currentGreeting);
    },
    onExportPostcard: () =>
      exportChristmasPostcard(canvas, () => postProc.render(clock.elapsedTime), currentGreeting),
    onVirtualJoystick: (x, y) => {
      soundscape.unlock();
      controller.setVirtualMove(x, y);
    },
  });

  if (boot.autoStart || boot.initialCam) {
    ui.hideSplash();
    if (boot.initialCam) {
      controller.applyPresetImmediately(boot.initialCam);
      controller.goToPreset(boot.initialCam);
    } else {
      controller.goToPreset('overview');
    }
  } else {
    controller.setIntroMode();
  }

  if (boot.demoTrail) {
    snowGround.stampDemoTrail();
  }

  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    postProc.resize(w, h);
  });

  // 8. Main Animation Loop + Lightweight FPS & Geometry Telemetry
  let smoothedFps = 60;
  let statsEl: HTMLDivElement | null = null;
  let statsTimer = 0;

  if (boot.showStats) {
    statsEl = document.createElement('div');
    statsEl.className = 'stats-badge';
    document.body.appendChild(statsEl);
  }

  window.__CHRISTMAS_DEBUG__ = {
    goToPreset: (id: string) => {
      ui.hideSplash();
      controller.applyPresetImmediately(id);
      controller.goToPreset(id);
    },
    stampDemoTrail: () => snowGround.stampDemoTrail(),
    updateGreeting: (g: GreetingData) => {
      currentGreeting = { ...g };
      greetingCard.updateGreeting(currentGreeting);
    },
    getStats: () => {
      const stats = postProc.getSceneStats();
      return {
        fps: Math.round(smoothedFps),
        drawCalls: stats.drawCalls,
        triangles: stats.triangles,
        isMobile,
      };
    },
  };

  function animate() {
    requestAnimationFrame(animate);
    const delta = Math.min(clock.getDelta(), 0.1);
    const elapsed = clock.elapsedTime;

    if (delta > 0.0001) {
      smoothedFps = THREE.MathUtils.lerp(smoothedFps, 1 / delta, 0.08);
    }

    controller.update(delta, elapsed);
    skyAurora.update(elapsed);
    snowGround.update(delta, elapsed);
    cabin.update(elapsed, delta);
    tree.update(elapsed);
    fireplace.update(elapsed, delta);
    greetingCard.update(elapsed, delta);
    snowfall.update(elapsed, camera.position);
    soundscape.update(delta, camera.position);

    postProc.render(elapsed);

    if (statsEl) {
      statsTimer += delta;
      if (statsTimer > 0.25) {
        statsTimer = 0;
        const stats = postProc.getSceneStats();
        statsEl.textContent = `FPS ${Math.round(smoothedFps)} | Calls ${stats.drawCalls} | Tris ${stats.triangles.toLocaleString()} | ${isMobile ? 'Mobile' : 'Desktop'}`;
      }
    }
  }

  animate();
}

bootstrap();
