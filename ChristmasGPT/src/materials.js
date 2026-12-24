import * as THREE from 'three'

const loader = new THREE.TextureLoader()

export async function texture(path, color = false) {
  const map = await loader.loadAsync(import.meta.env.BASE_URL + path)
  if (color) map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = THREE.RepeatWrapping
  return map
}

export async function materials() {
  const standard = (color, metalness, roughness) => new THREE.MeshStandardMaterial({
    vertexColors: true, color, roughness, metalness
  })
  async function surface(id, tile, strength) {
    const [map, normalMap, roughnessMap] = await Promise.all(
      ['', '-n', '-r'].map(ext => texture(`surfaces/${id}${ext}.webp`, !ext))
    )
    for (const t of [map, normalMap, roughnessMap]) {
      t.wrapT = THREE.RepeatWrapping
      t.anisotropy = id === 'snow' ? 8 : 4
    }
    const m = new THREE.MeshStandardMaterial({
      vertexColors: true, map, normalMap, roughnessMap, normalScale: new THREE.Vector2(strength, strength)
    })
    m.userData.tile = tile
    return m
  }
  const [snow, timber, stone, windows] = await Promise.all([
    surface('snow', 3.6, 1.45), surface('timber', 2.4, 0.85), surface('stone', 1.6, 1),
    texture('surfaces/windows.webp', true)
  ])
  windows.anisotropy = 4
  const glass = standard(0x577399, 0.72, 0.105)
  glass.envMapIntensity = 1.8
  return {
    snow, timber, stone, glass, windows,
    paint: standard(0xffffff, 0.075, 0.42),
    iron: standard(0xffffff, 0.62, 0.36),
    brass: standard(0xffd795, 0.76, 0.23),
    light: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
  }
}
