import * as THREE from 'three';
import {
  BOX_COLLIDERS,
  CAMERA_PRESETS,
  CIRCLE_COLLIDERS,
  CameraPreset,
  WALKABLE_RADIUS,
} from '../config/sceneConfig';
import { getGroundHeight } from '../scene/createSnowGround';

export type ControlMode = 'intro' | 'walk' | 'preset';

export interface PlayerControllerCallbacks {
  onStep: (x: number, z: number, heading: number, isLeft: boolean) => void;
  onInspectProp: (propId: string) => void;
  onModeChange?: (mode: ControlMode, activePresetId: string | null) => void;
}

export class PlayerController {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly domElement: HTMLElement;
  private readonly interactiveMeshes: THREE.Object3D[];
  private readonly callbacks: PlayerControllerCallbacks;

  private mode: ControlMode = 'intro';
  private activePresetId: string | null = 'overview';

  // First-person player state
  public readonly playerPos = new THREE.Vector3(0.2, 1.68, 8.3);
  private yaw = 0.03; // Looking north (-Z)
  private pitch = 0.06;
  private readonly eyeHeight = 1.65;

  // Input states
  private readonly keys = new Set<string>();
  private virtualMove = { x: 0, y: 0 }; // Mobile virtual joystick [-1, 1]
  private isDragging = false;
  private dragMoved = false;
  private lastPointer = { x: 0, y: 0 };

  // Footstep cadence & head-bob
  private strideAccum = 0;
  private isLeftFoot = true;
  private bobPhase = 0;

  // Smooth camera preset transition state
  private targetPos = new THREE.Vector3(0.3, 2.35, 9.7);
  private targetLookAt = new THREE.Vector3(-0.3, 2.55, -2.2);
  private currentLookAt = new THREE.Vector3(-0.3, 2.55, -2.2);
  private targetFov = 52;

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();

  constructor(
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    interactiveMeshes: THREE.Object3D[],
    callbacks: PlayerControllerCallbacks
  ) {
    this.camera = camera;
    this.domElement = domElement;
    this.interactiveMeshes = interactiveMeshes;
    this.callbacks = callbacks;

    this.bindEvents();
    this.applyPresetImmediately('overview');
  }

  public setVirtualMove(x: number, y: number): void {
    this.virtualMove.x = x;
    this.virtualMove.y = y;
    if ((Math.abs(x) > 0.08 || Math.abs(y) > 0.08) && this.mode !== 'walk') {
      this.enterWalkModeFromCamera();
    }
  }

  public startWalking(): void {
    this.mode = 'walk';
    this.activePresetId = null;
    this.playerPos.set(0.15, getGroundHeight(0.15, 8.2) + this.eyeHeight, 8.2);
    this.yaw = 0.02;
    this.pitch = 0.07;
    this.callbacks.onModeChange?.('walk', null);
  }

  public enterWalkModeFromCamera(): void {
    this.mode = 'walk';
    this.activePresetId = null;
    // Clamp current camera X/Z safely into walkable courtyard
    const clamped = this.resolveCollisions(this.camera.position.x, this.camera.position.z);
    this.playerPos.set(clamped.x, getGroundHeight(clamped.x, clamped.z) + this.eyeHeight, clamped.z);

    // Derive yaw/pitch smoothly from current camera look direction
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    this.yaw = Math.atan2(-forward.x, -forward.z);
    this.pitch = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(forward.y, -0.95, 0.95)), -0.7, 0.85);
    this.targetFov = 54;
    this.callbacks.onModeChange?.('walk', null);
  }

  private getEffectiveFov(baseFov: number): number {
    // Widen vertical FOV gently on narrow mobile portrait viewports so signboard & cabin frame cleanly
    return this.camera.aspect < 0.78 ? Math.min(baseFov + 14, 72) : baseFov;
  }

  public goToPreset(presetId: string): void {
    const preset = CAMERA_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    this.mode = 'preset';
    this.activePresetId = preset.id;
    this.targetPos.set(...preset.position);
    this.targetLookAt.set(...preset.target);
    this.targetFov = this.getEffectiveFov(preset.fov ?? 52);
    this.callbacks.onModeChange?.('preset', preset.id);
  }

  public applyPresetImmediately(presetId: string): void {
    const preset: CameraPreset =
      CAMERA_PRESETS.find((p) => p.id === presetId) ?? CAMERA_PRESETS[0];
    this.activePresetId = preset.id;
    this.targetPos.set(...preset.position);
    this.targetLookAt.set(...preset.target);
    this.currentLookAt.copy(this.targetLookAt);
    this.targetFov = this.getEffectiveFov(preset.fov ?? 52);

    this.camera.position.copy(this.targetPos);
    this.camera.fov = this.targetFov;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(this.currentLookAt);
  }

  public setIntroMode(): void {
    this.mode = 'intro';
    this.activePresetId = 'overview';
  }

  public getMode(): ControlMode {
    return this.mode;
  }

  public getActivePresetId(): string | null {
    return this.activePresetId;
  }

  private bindEvents(): void {
    window.addEventListener('keydown', (e) => {
      if (this.isTypingInInput(e.target)) return;
      const code = e.code;
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
        this.keys.add(code);
        if (this.mode === 'preset') {
          this.enterWalkModeFromCamera();
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    this.domElement.addEventListener('pointerdown', (e) => {
      if (this.mode === 'intro') return;
      this.isDragging = true;
      this.dragMoved = false;
      this.lastPointer = { x: e.clientX, y: e.clientY };
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastPointer.x;
      const dy = e.clientY - this.lastPointer.y;
      if (Math.hypot(dx, dy) > 4) {
        this.dragMoved = true;
      }
      this.lastPointer = { x: e.clientX, y: e.clientY };

      if (this.mode === 'preset' && this.dragMoved) {
        this.enterWalkModeFromCamera();
      }

      if (this.mode === 'walk') {
        const sensitivity = 0.0038;
        this.yaw -= dx * sensitivity;
        this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sensitivity, -0.68, 0.92);
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (!this.isDragging) return;
      this.isDragging = false;

      // Single click / tap without dragging checks interactive 3D greeting props
      if (!this.dragMoved && this.mode !== 'intro') {
        this.handleTapRaycast(e.clientX, e.clientY);
      }
    });
  }

  private isTypingInInput(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    return ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
  }

  private handleTapRaycast(clientX: number, clientY: number): void {
    const rect = this.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const hits = this.raycaster.intersectObjects(this.interactiveMeshes, false);
    if (hits.length > 0) {
      const propId = hits[0].object.userData.interactive as string | undefined;
      if (propId) {
        this.callbacks.onInspectProp(propId);
      }
    }
  }

  private resolveCollisions(nx: number, nz: number): { x: number; z: number } {
    let x = nx;
    let z = nz;
    const playerR = 0.42;

    // 1. Keep inside walkable courtyard perimeter
    const distFromOrigin = Math.hypot(x, z);
    if (distFromOrigin > WALKABLE_RADIUS) {
      const scale = WALKABLE_RADIUS / distFromOrigin;
      x *= scale;
      z *= scale;
    }

    // 2. Circle colliders (tree, firepit, signboard, snowman, lamps)
    for (const c of CIRCLE_COLLIDERS) {
      const dx = x - c.x;
      const dz = z - c.z;
      const dist = Math.hypot(dx, dz);
      const minD = c.radius + playerR;
      if (dist < minD) {
        const push = dist > 0.001 ? minD / dist : 1;
        x = c.x + dx * push;
        z = c.z + dz * push;
      }
    }

    // 3. Box colliders (cabin footprint)
    for (const b of BOX_COLLIDERS) {
      const closestX = THREE.MathUtils.clamp(x, b.minX, b.maxX);
      const closestZ = THREE.MathUtils.clamp(z, b.minZ, b.maxZ);
      const dx = x - closestX;
      const dz = z - closestZ;
      const dist = Math.hypot(dx, dz);
      if (dist < playerR) {
        if (dist > 0.0001) {
          x = closestX + (dx / dist) * playerR;
          z = closestZ + (dz / dist) * playerR;
        } else {
          // Push gently out toward front of cabin
          z = b.maxZ + playerR;
        }
      }
    }

    return { x, z };
  }

  public update(delta: number, elapsed: number): void {
    const dt = Math.min(delta, 0.05);

    if (this.mode === 'intro') {
      // Gentle slow cinematic drift framing the entire snowy Nordic courtyard & Aurora
      const orbitAngle = Math.sin(elapsed * 0.16) * 0.24;
      const radius = 10.6;
      this.camera.position.set(
        Math.sin(orbitAngle) * radius,
        2.65 + Math.sin(elapsed * 0.35) * 0.12,
        Math.cos(orbitAngle) * radius - 0.6
      );
      this.currentLookAt.set(-0.35, 2.55, -2.1);
      this.camera.lookAt(this.currentLookAt);
      return;
    }

    if (this.mode === 'preset') {
      const lerpFactor = 1 - Math.exp(-4.2 * dt);
      this.camera.position.lerp(this.targetPos, lerpFactor);
      this.currentLookAt.lerp(this.targetLookAt, lerpFactor);
      this.camera.lookAt(this.currentLookAt);

      if (Math.abs(this.camera.fov - this.targetFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, this.targetFov, lerpFactor);
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    // First-person free walk mode
    let moveForward = 0;
    let moveRight = 0;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveForward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveForward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveRight -= 1;

    moveForward += this.virtualMove.y;
    moveRight += this.virtualMove.x;

    const inputLen = Math.hypot(moveForward, moveRight);
    if (inputLen > 1) {
      moveForward /= inputLen;
      moveRight /= inputLen;
    }

    const walkSpeed = 3.25;
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);

    // Forward vector is (-sinY, -cosY), right vector is (cosY, -sinY)
    const vx = (-sinY * moveForward + cosY * moveRight) * walkSpeed * dt;
    const vz = (-cosY * moveForward - sinY * moveRight) * walkSpeed * dt;

    const prevX = this.playerPos.x;
    const prevZ = this.playerPos.z;
    const next = this.resolveCollisions(prevX + vx, prevZ + vz);

    const movedDist = Math.hypot(next.x - prevX, next.z - prevZ);
    this.playerPos.x = next.x;
    this.playerPos.z = next.z;

    const groundY = getGroundHeight(next.x, next.z);
    if (movedDist > 0.002) {
      this.strideAccum += movedDist;
      this.bobPhase += movedDist * 4.6;
      if (this.strideAccum >= 0.66) {
        this.strideAccum = 0;
        const moveHeading = Math.atan2(next.x - prevX, next.z - prevZ);
        this.callbacks.onStep(next.x, next.z, moveHeading, this.isLeftFoot);
        this.isLeftFoot = !this.isLeftFoot;
      }
    }

    const bobOffset = movedDist > 0.002 ? Math.sin(this.bobPhase) * 0.038 : 0;
    const desiredY = groundY + this.eyeHeight + bobOffset;
    this.playerPos.y = THREE.MathUtils.lerp(this.playerPos.y, desiredY, 1 - Math.exp(-12 * dt));

    this.camera.position.lerp(this.playerPos, 1 - Math.exp(-16 * dt));

    const lookDir = new THREE.Vector3(
      -Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch)
    );
    this.currentLookAt.copy(this.camera.position).add(lookDir);
    this.camera.lookAt(this.currentLookAt);

    if (Math.abs(this.camera.fov - this.targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, this.targetFov, 1 - Math.exp(-5 * dt));
      this.camera.updateProjectionMatrix();
    }
  }
}
