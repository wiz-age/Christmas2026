import * as THREE from 'three'
import { atlasDepth, gridSize } from './lighting.js'

// Development only. No GPU readback in the interactive rendering path.
export async function bake(renderer, scene, grid, sky) {
  const [nx, ny, nz] = gridSize
  const count = nx * ny * nz
  const fog = scene.fog
  sky.visible = false
  scene.fog = null
  renderer.setClearColor(0)
  for (let pass = 0; pass < 2; pass++) {
    for (let start = 0; start < count; start += nx) {
      grid.bake(renderer, scene, { cubemapSize: 8, near: 0.13, far: 19, pass, start, count: nx })
      if (start % (nx * nz) === 0) console.log(`SH ${pass + 1}/2: ${start}/${count}`)
      await new Promise(requestAnimationFrame)
    }
  }
  sky.visible = true
  scene.fog = fog
  const copy = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { atlas: { value: grid.texture } },
    vertexShader: 'void main(){ gl_Position=vec4(position,1.); }',
    fragmentShader: `
      uniform highp sampler3D atlas;
      void main(){
        ivec2 p = ivec2(gl_FragCoord.xy);
        gl_FragColor = texelFetch(atlas, ivec3(p.x, p.y % ${ny}, p.y / ${ny}), 0);
      }`
  }))
  const out = new THREE.WebGLRenderTarget(nx, ny*atlasDepth, { type: THREE.FloatType, depthBuffer: false })
  copy.frustumCulled = false
  renderer.setRenderTarget(out)
  renderer.render(copy, new THREE.OrthographicCamera(-1,1,1,-1,0,1))
  renderer.setRenderTarget(null)
  const floats = new Float32Array(nx*ny*atlasDepth*4)
  renderer.readRenderTargetPixels(out, 0, 0, nx, ny*atlasDepth, floats)
  const half = new Uint16Array(floats.length)
  for (let i = 0; i < floats.length; i++) {
    const cell = i >> 2
    const x = cell % nx
    const y = Math.floor(cell / nx) % ny
    const z = Math.floor(cell / (nx*ny)) % (nz+2)
    if (!Number.isFinite(floats[i])) throw Error(`探针 ${cell} 无效`)
    if (x && x < nx-1 && y < ny-1 && z > 1 && z < nz) half[i] = THREE.DataUtils.toHalfFloat(.865*floats[i])
  }
  if (!half.some(v => v)) throw Error('烘焙结果为空')
  return Array.from(half)
}
