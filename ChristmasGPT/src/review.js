// Imported only by Vite's development build, never by the Pages bundle.
import { viewpoint } from './plan.js'
import { soundscape } from './sound.js'

export function installReview({ walker, grid, film, frame, renderer, camera, fire, letter, tracks,
  setClock, play, clock, size }) {
  const gl = renderer.getContext()
  const intensity = grid.intensity
  function set(pose, t = 3.6, pulse = 0) {
    walker.set(typeof pose === 'number' ? viewpoint(pose, camera.aspect) : pose)
    setClock(t,pulse)
    film.resetExposure()
    frame()
  }
  function stats() {
    const { calls, triangles } = renderer.info.render
    const { x,z,pitch,yaw } = walker.player
    return { calls, triangles, samples: film.samples, t: clock(), x, z, pitch, yaw,
      y: camera.position.y, steps: tracks.mesh.count, width:gl.drawingBufferWidth, height:gl.drawingBufferHeight }
  }
  function probes(enabled) {
    grid.intensity = enabled ? intensity : 0
    frame()
  }
  function metrics() {
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight
    const image = active => {
      probes(active)
      const pixels = new Uint8Array(w*h*4)
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      return pixels
    }
    const off = image(false), on = image(true)
    const luma = (p,i) => p[i]*.2126+p[i+1]*.7152+p[i+2]*.0722
    let black = 0, white = 0, shade = 0, lift = 0
    for (let i = 0; i < on.length; i+=4) {
      const v = luma(on,i)
      if (v < 4) black++
      if (v > 251) white++
      if (v < 100) { shade++; lift += v-luma(off,i) }
    }
    return { black: black/(w*h), white: white/(w*h), shadowLift: lift/shade, ...stats() }
  }
  const capture = (type = 'image/png') => {
    frame()
    return renderer.domElement.toDataURL(type,.97).split(',')[1]
  }
  window.review = {
    stats, set, play, probes, metrics, capture, size, step: frame, write: letter.write,
    async track(path) {
      const ctx = new OfflineAudioContext(2, 48000*5, 48000)
      const s = soundscape(ctx, fire.center)
      path.forEach((p,i) => s.position(p,i*5/path.length))
      s.ring(.06)
      for (const time of [.56,1.14,1.72,2.3,2.88,3.46]) s.step(time)
      s.ring(3.49)
      s.out.gain.setValueAtTime(.76,4.56)
      s.out.gain.linearRampToValueAtTime(0,5)
      const buffer = await ctx.startRendering()
      const pcm = new Int16Array(buffer.length*2)
      for (let ch = 0; ch < 2; ch++) {
        const data = buffer.getChannelData(ch)
        for (let i = 0; i < data.length; i++) pcm[2*i+ch] = Math.round(Math.max(-1,Math.min(1,data[i]))*32767)
      }
      const bytes = new Uint8Array(pcm.buffer)
      let raw = ''
      for (let i = 0; i < bytes.length; i+=16384) raw += String.fromCharCode(...bytes.subarray(i,i+16384))
      return btoa(raw)
    }
  }
}
