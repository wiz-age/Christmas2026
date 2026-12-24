import * as THREE from 'three'
import { LightProbeGridWebGL } from 'three/addons/lighting/LightProbeGridWebGL.js'
import { moon } from './sky.js'
import { lamps } from './plan.js'

export const gridSize = [13, 4, 15]
const [nx, ny, nz] = gridSize
export const atlasDepth = 7 * (nz + 2)
export const atlasBytes = nx * ny * atlasDepth * 8

export function probeGrid() {
  const grid = new LightProbeGridWebGL(29, 8.8, 32, nx, ny, nz)
  grid.position.set(0, 4.08, 2.5)
  grid.updateBoundingBox()
  grid.intensity = 0.54
  return grid
}

export function attachAtlas(grid, bytes) {
  if (bytes.byteLength !== atlasBytes) throw Error('间接光数据长度错误')
  const texture = new THREE.Data3DTexture(new Uint16Array(bytes), nx, ny, atlasDepth)
  texture.type = THREE.HalfFloatType
  texture.format = THREE.RGBAFormat
  texture.minFilter = texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  grid.texture = texture
}

export function lighting(renderer, scene, mobile) {
  const fill = new THREE.HemisphereLight(0x9eb8ef, 0x3d4c68, 0.72)
  const key = new THREE.DirectionalLight(0x8eb6ff, 1.85)
  key.castShadow = true
  const shadow = key.shadow
  const side = Math.min(renderer.capabilities.maxTextureSize, mobile ? 1536 : 3072)
  shadow.mapSize.set(side, side)
  Object.assign(shadow.camera, { near: 0.5, far: 85, left: -21, right: 21, top: 21, bottom: -21 })
  shadow.camera.updateProjectionMatrix()
  shadow.normalBias = 0.028
  shadow.bias = -0.00022
  shadow.radius = 2.7
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  scene.add(key, key.target, fill)

  for (const [x,z] of lamps.slice(0, 2)) {
    const light = new THREE.PointLight(0xffaa54, 11.7, 6.95, 2)
    light.position.set(x, 2.78, z)
    scene.add(light)
  }
  const tree = new THREE.PointLight(0xffab4e, 5.3, 6.3, 2)
  tree.position.set(.46, 2.87, 2.82)
  scene.add(tree)
  const star = new THREE.PointLight(0xffbc59, 6.45, 5.2, 2)
  star.position.set(-.32, 6.69, 1.13)
  scene.add(star)

  let sx, sz
  function follow(pos, pulse = 0) {
    tree.intensity = 5.3 + pulse * 10
    star.intensity = 6.45 + pulse * 13
    const x = Math.round(pos.x / 12) * 12
    const z = Math.round((pos.z - 3) / 20) * 20 + 3
    if (x === sx && z === sz) return
    sx = x
    sz = z
    key.target.position.set(x, 1.5, z)
    key.position.copy(moon).multiplyScalar(42).add(key.target.position)
    renderer.shadowMap.needsUpdate = true
  }
  follow({ x: 0, z: 3 })
  // Capture the actual square from eye level, including warm windows and snow
  // beneath the horizon, before adding camera-relative snow or baked irradiance.
  const generator = new THREE.PMREMGenerator(renderer)
  const reflection = generator.fromScene(scene, 0, .15, 139, {
    size: 256, position: new THREE.Vector3(1.4,1.61,4.25)
  })
  scene.environment = reflection.texture
  scene.environmentIntensity = .57
  generator.dispose()
  fill.intensity = .51
  return { key, follow }
}
