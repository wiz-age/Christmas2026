// Cabin footprints in metres. The local +Z face is the gable with the door.
export const cabins = [
  { x: -8.25, z: -1.6, yaw: 0.64, w: 5.7, d: 6.4, eave: 3.25, ridge: 5.9, color: 0xb95839 },
  { x: 8.55, z: -0.95, yaw: -0.62, w: 5.85, d: 6.5, eave: 3.2, ridge: 6.05, color: 0xc27c47 },
  { x: 3.15, z: -14.45, yaw: -0.22, w: 5.85, d: 5.6, eave: 2.9, ridge: 5.1, color: 0xb85338 },
  { x: 14.5, z: -10.7, yaw: -0.96, w: 6.4, d: 6.8, eave: 3.55, ridge: 5.7, color: 0xa46540 },
  { x: -15.6, z: -8.6, yaw: 1.12, w: 6.6, d: 6.1, eave: 3.35, ridge: 6.5, color: 0xb07845 },
  { x: -13.8, z: 11.1, yaw: 1.9, w: 5.9, d: 6.0, eave: 3.4, ridge: 5.8, color: 0xbc6737 },
  { x: 11.2, z: 14.5, yaw: -2.32, w: 6.3, d: 6.8, eave: 3.25, ridge: 5.8, color: 0x976541 },
  { x: -4.5, z: 22.7, yaw: 2.83, w: 5.6, d: 6.6, eave: 3.0, ridge: 5.5, color: 0xbe5035 },
  { x: 5.05, z: 24, yaw: -2.98, w: 6.4, d: 6.4, eave: 3.25, ridge: 6.0, color: 0xc78756 }
]

export const lamps = [
  [-3.95, 6.6], [4.45, 5.2], [-4.55, -4.4], [2.25, -8.95],
  [4.55, 13.8], [-4.7, 16.9], [-10.4, 5.8], [10.7, 7.3]
]

export const hearth = { x: 6.35, z: -6.5, yaw: -0.81 }
export const board = { x: 0, z: 2.52, y: 1.13, w: 2.38, h: 1.13 }
export const snowman = [3.15, 5.35]
export const postbox = [-3.04, 5.42]
// [x1,z1,x2,z2] with deliberate gaps at both entrances to the square.
export const fences = [
  [-3.55, 6.7, -3.0, 10.05], [3.6, 6.5, 3.16, 10.05],
  [-3.08, 12.6, -3.9, 17.4], [3.34, 12.6, 4.3, 17.4],
  [-7.7, -7.4, -4.8, -7.7], [0.05, -8.6, 2.2, -8.75],
  [8.6, -6.3, 10.32, -5.9], [-11.5, 5.0, -8.7, 5.75]
]

// [x, z, height, crown radius]
export const firs = [
  [-6.55, 6.8, 7.8, 1.83], [6.7, 6.6, 7.25, 1.88],
  [-5.35, 7.82, 3.6, 1.07], [5.35, 7.65, 3.8, 0.96],
  [-5.35, 13.95, 6.75, 1.52], [5.78, 15.3, 7.3, 1.8],
  [-8.15, 15.6, 5.1, 1.22], [8.35, 6.1, 5.1, 1.16],
  [-7.8, -7.35, 6.6, 1.52], [0.3, -10.87, 6.8, 1.63],
  [3.8, -9.43, 4.2, 1.2], [8.2, -8.2, 6.9, 1.78],
  [-12.3, 3.2, 6.9, 1.69], [13.1, 4.35, 7.95, 1.77],
  [-1.15, 19.2, 4.4, 1.1], [11.5, -6.5, 5.9, 1.35]
]

export function ground(x, z) {
  const along = Math.abs(x - Math.sin(z * 0.53) * 0.48)
  const verge = Math.exp(-((along - 3.45) ** 2) * 1.5) * Math.min(1, Math.max(0, (z - 4.8) / 2))
  const ripples = Math.sin(x * 1.14 + z) * Math.sin(z * 0.65 - x * 0.44)
  return 0.022 * ripples + 0.014 * Math.cos(x * 2.4 - z * 0.82) +
    0.01 * Math.cos(x * 4.5 + z * 1.9) + verge * (0.17 + ripples * 0.052) -
    0.034 * Math.exp(-(along ** 2) * 0.62)
}

export const spots = [
  { name: '圣诞广场', x: 0, z: 12.2, yaw: 0, pitch: 0.145 },
  { name: '星光树下', x: 0, z: 5.2, yaw: 0, pitch: -0.145 },
  { name: '壁炉小径', x: 3.47, z: -3.94, yaw: 0.81, pitch: -0.07 },
  { name: '极光林间', x: -2.58, z: -7.18, yaw: 2.94, pitch: 0.37 }
]

// Keep the sign inside a tall phone's narrow horizontal field of view.
export function viewpoint(index, aspect) {
  const pose = { ...spots[index] }
  if (aspect < 0.9) {
    if (index === 0) Object.assign(pose, { z: 13.3, pitch: 0.175 })
    if (index === 1) Object.assign(pose, { z: 2.52 + 2.88 / (aspect * 1.55), pitch: -0.055 })
    if (index === 2) Object.assign(pose, { x: 2.72, z: -3.21 })
  }
  return pose
}
