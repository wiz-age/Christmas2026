import * as THREE from 'three';

export interface GreetingData {
  to: string;
  msg: string;
  from: string;
}

export interface CameraPreset {
  id: string;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
  fov?: number;
}

export interface CircleCollider {
  x: number;
  z: number;
  radius: number;
}

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface BootOptions {
  greeting: GreetingData;
  initialCam: string | null;
  autoStart: boolean;
  demoTrail: boolean;
  hideUI: boolean;
  showStats: boolean;
}

export const DEFAULT_GREETING: GreetingData = {
  to: '远方的朋友',
  msg: '愿极光落进你的窗前\n圣诞快乐，岁岁平安',
  from: '老金',
};

export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'overview',
    label: '雪夜全景',
    position: [0.65, 2.48, 10.65],
    target: [0.15, 2.6, -2.0],
    fov: 54,
  },
  {
    id: 'tree',
    label: '圣诞灯牌',
    position: [2.75, 2.15, 5.75],
    target: [0.9, 2.75, -0.75],
    fov: 52,
  },
  {
    id: 'fireplace',
    label: '暖光壁炉',
    position: [3.35, 1.74, 3.85],
    target: [5.65, 1.32, -0.75],
    fov: 52,
  },
  {
    id: 'card',
    label: '壁炉贺卡',
    position: [5.92, 1.42, 2.52],
    target: [6.75, 1.06, 1.45],
    fov: 40,
  },
  {
    id: 'footprints',
    label: '踩雪脚印',
    position: [-1.1, 1.34, 6.95],
    target: [0.25, 0.08, 1.85],
    fov: 48,
  },
  {
    id: 'aurora',
    label: '仰望极光',
    position: [-0.4, 1.65, 7.2],
    target: [-0.6, 8.2, -16.0],
    fov: 58,
  },
];

// Landmark positions balanced for clean sightlines across all 6 camera presets
export const LANDMARKS = {
  tree: new THREE.Vector3(0, 0, -2.2),
  cabin: new THREE.Vector3(-6.4, 0, -4.3),
  fireplace: new THREE.Vector3(5.7, 0, -0.85),
  signboard: new THREE.Vector3(2.15, 0, 1.35),
  cardTable: new THREE.Vector3(6.75, 0, 1.45),
  snowman: new THREE.Vector3(-3.45, 0, 3.35),
  lamps: [
    new THREE.Vector3(-5.25, 0, 5.1),
    new THREE.Vector3(4.55, 0, 5.45),
    new THREE.Vector3(-7.45, 0, 1.15),
  ],
};

export const CIRCLE_COLLIDERS: CircleCollider[] = [
  { x: 0, z: -2.2, radius: 2.05 },
  { x: 5.7, z: -0.85, radius: 1.45 },
  { x: 6.75, z: 1.45, radius: 0.7 },
  { x: 2.15, z: 1.35, radius: 1.05 },
  { x: -3.45, z: 3.35, radius: 0.85 },
  { x: -5.25, z: 5.1, radius: 0.35 },
  { x: 4.55, z: 5.45, radius: 0.35 },
  { x: -7.45, z: 1.15, radius: 0.35 },
];

export const BOX_COLLIDERS: BoxCollider[] = [
  { minX: -9.8, maxX: -3.2, minZ: -7.9, maxZ: -0.9 },
];

export const WALKABLE_RADIUS = 11.4;

export function sanitizeText(raw: string | null, maxLength: number, fallback: string): string {
  if (!raw) return fallback;
  const cleaned = raw
    .replace(/[<>]/g, '')
    .replace(/\r\n/g, '\n')
    .trim()
    .slice(0, maxLength);
  return cleaned || fallback;
}

export function parseBootOptions(): BootOptions {
  const params = new URLSearchParams(window.location.search);
  const greeting: GreetingData = {
    to: sanitizeText(params.get('to'), 16, DEFAULT_GREETING.to),
    msg: sanitizeText(params.get('msg'), 60, DEFAULT_GREETING.msg),
    from: sanitizeText(params.get('from'), 16, DEFAULT_GREETING.from),
  };

  return {
    greeting,
    initialCam: params.get('cam'),
    autoStart: params.get('autostart') === '1',
    demoTrail: params.get('demoTrail') === '1',
    hideUI: params.get('hideUI') === '1',
    showStats: params.get('stats') === '1',
  };
}

export function buildShareUrl(greeting: GreetingData): string {
  const url = new URL(window.location.href);
  url.search = '';
  if (greeting.to.trim()) url.searchParams.set('to', greeting.to.trim());
  if (greeting.msg.trim()) url.searchParams.set('msg', greeting.msg.trim());
  if (greeting.from.trim()) url.searchParams.set('from', greeting.from.trim());
  return url.toString();
}

export function isMobileDevice(): boolean {
  return (
    window.innerWidth < 768 ||
    /Android|iPhone|iPad|iPod|MicroMessenger/i.test(navigator.userAgent)
  );
}
