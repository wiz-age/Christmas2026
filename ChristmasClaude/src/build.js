import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler()
export const place = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) =>
  new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)),
    typeof s === 'number' ? new T.Vector3(s, s, s) : new T.Vector3(...s))

// 静态场景按材质合批：整座小镇的墙、屋顶、积雪各只有一次绘制。
export class Batch {
  constructor() { this.parts = new Map() }
  add(material, geometry, matrix, color = 0xffffff, uv = null) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone()
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name)
    if (uv) worldUV(g, uv)
    if (matrix) g.applyMatrix4(matrix)
    const c = new T.Color(color), n = g.attributes.position.count, colors = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3)
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    if (!this.parts.has(material)) this.parts.set(material, [])
    this.parts.get(material).push(g)
    return this
  }
  box(material, w, h, d, matrix, color, tile = 1.6) {
    return this.add(material, new T.BoxGeometry(w, h, d), matrix, color, tile)
  }
  build({ cast = true, receive = true } = {}) {
    const group = new T.Group()
    for (const [material, list] of this.parts) {
      const mesh = new T.Mesh(mergeGeometries(list), material)
      mesh.castShadow = cast && !material.userData.noShadow
      mesh.receiveShadow = receive
      group.add(mesh)
      for (const g of list) g.dispose()
    }
    this.parts.clear()
    return group
  }
}
// 按物体局部尺寸投影 UV，单位是米，木板宽度在所有房子上一致。
function worldUV(g, tile) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i))
    const [u, v] = ay > ax && ay > az ? [p.getX(i), p.getZ(i)] : ax > az ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)]
    uv[i * 2] = u / tile
    uv[i * 2 + 1] = v / tile
  }
  g.setAttribute('uv', new T.BufferAttribute(uv, 2))
}
export function instances(geometry, material, matrices, colors) {
  const mesh = new T.InstancedMesh(geometry, material, matrices.length)
  matrices.forEach((m, i) => mesh.setMatrixAt(i, m))
  colors?.forEach((c, i) => mesh.setColorAt(i, c))
  mesh.computeBoundingSphere()
  return mesh
}
export function aim(from, to, thickness = 1) {
  const a = new T.Vector3(...from), b = new T.Vector3(...to), d = b.clone().sub(a), len = d.length()
  q.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize())
  return new T.Matrix4().compose(a.add(b).multiplyScalar(.5), q.clone(), new T.Vector3(thickness, len, thickness))
}
