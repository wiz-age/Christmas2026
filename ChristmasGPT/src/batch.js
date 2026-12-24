import * as THREE from 'three'

// Stable across the baking pass, browser visits and still/video capture.
export function random(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

const unitBox = new THREE.BoxGeometry()
const primitives = new Map()
const up = new THREE.Vector3(0, 1, 0)
const q = new THREE.Quaternion()
const euler = new THREE.Euler()
const v = new THREE.Vector3()
const n = new THREE.Vector3()
const tint = new THREE.Color()
const transform = new THREE.Matrix4()
const inverseTranspose = new THREE.Matrix3()

// Bake primitives into one indexed geometry per material. Tiles keep their phase
// across boards and bricks; UV-mapped details keep the source mesh's own UVs.
export class Batch {
  groups = new Map()

  box(mat, color, center, size, rotation) {
    return this.geometry(mat, color, unitBox, center, size, rotation)
  }

  ball(mat, color, center, radii, segments = 8, rings = 6, rotation) {
    const key = `s${segments}:${rings}`
    if (!primitives.has(key)) primitives.set(key, new THREE.SphereGeometry(1, segments, rings))
    return this.geometry(mat, color, primitives.get(key), center, radii, rotation)
  }

  rod(mat, color, a, b, radius, segments = 8, endRadius = radius) {
    v.fromArray(b).sub(n.fromArray(a))
    const length = v.length()
    if (length < 1e-6 || radius + endRadius <= 0) return this
    q.setFromUnitVectors(up, v.normalize())
    const key = `r${segments}:${(endRadius / (radius + endRadius)).toFixed(3)}`
    const scale = Math.max(radius, endRadius)
    if (!primitives.has(key)) {
      primitives.set(key, new THREE.CylinderGeometry(endRadius / scale, radius / scale, 1, segments))
    }
    const center = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
    return this.geometry(mat, color, primitives.get(key), center, [scale, length, scale], q)
  }

  geometry(mat, color, geo, center = [0, 0, 0], scale = [1, 1, 1], rotation) {
    if (!this.groups.has(mat)) {
      this.groups.set(mat, { position: [], normal: [], color: [], uv: [], index: [] })
    }
    const data = this.groups.get(mat)
    const start = data.position.length / 3
    if (Array.isArray(color)) tint.fromArray(color)
    else tint.set(color)
    if (!rotation) q.identity()
    else if (rotation.isQuaternion) q.copy(rotation)
    else q.setFromEuler(euler.set(...rotation))
    transform.compose(v.fromArray(center), q, n.fromArray(scale))
    inverseTranspose.getNormalMatrix(transform)

    if (!geo.attributes.normal) geo.computeVertexNormals()
    const attrs = geo.attributes
    const tile = mat.userData.tile
    for (let i = 0; i < attrs.position.count; i++) {
      v.fromBufferAttribute(attrs.position, i).applyMatrix4(transform)
      n.fromBufferAttribute(attrs.normal, i).applyNormalMatrix(inverseTranspose)
      data.position.push(v.x, v.y, v.z)
      data.normal.push(n.x, n.y, n.z)
      if (attrs.color) {
        data.color.push(tint.r * attrs.color.getX(i), tint.g * attrs.color.getY(i), tint.b * attrs.color.getZ(i))
      } else data.color.push(tint.r, tint.g, tint.b)
      if (tile) {
        const x = Math.abs(n.x), y = Math.abs(n.y), z = Math.abs(n.z)
        if (y >= x && y >= z) data.uv.push(v.x / tile, -v.z / tile)
        else data.uv.push((x > z ? v.z : v.x) / tile, v.y / tile)
      } else data.uv.push(attrs.uv?.getX(i) || 0, attrs.uv?.getY(i) || 0)
    }
    if (geo.index) {
      const idx = geo.index.array
      for (let j = 0; j < idx.length; j++) data.index.push(start + idx[j])
    } else {
      for (let j = 0; j < attrs.position.count; j++) data.index.push(start + j)
    }
    return this
  }

  finish() {
    const root = new THREE.Group()
    for (const [material, data] of this.groups) {
      const geo = new THREE.BufferGeometry()
      for (const id of ['position', 'normal', 'color', 'uv']) {
        geo.setAttribute(id, new THREE.Float32BufferAttribute(data[id], id === 'uv' ? 2 : 3))
      }
      geo.setIndex(data.index)
      const mesh = new THREE.Mesh(geo, material)
      mesh.castShadow = !material.userData.noShadow && !material.isMeshBasicMaterial
      mesh.receiveShadow = !material.isMeshBasicMaterial
      root.add(mesh)
    }
    this.groups.clear()
    return root
  }
}
