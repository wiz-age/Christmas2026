import { CHURCH, DOUDOU, TREE } from './layout.js'

// 没有音频文件：风、踩雪、柴火、教堂钟、雪橇铃和八音盒全部现场合成。
// 旋律是 1818 年的《平安夜》，早已进入公版。
const SCORE = [
  ['G4', 1.5], ['A4', .5], ['G4', 1], ['E4', 3], ['G4', 1.5], ['A4', .5], ['G4', 1], ['E4', 3],
  ['D5', 2], ['D5', 1], ['B4', 3], ['C5', 2], ['C5', 1], ['G4', 3],
  ['A4', 2], ['A4', 1], ['C5', 1.5], ['B4', .5], ['A4', 1], ['G4', 1.5], ['A4', .5], ['G4', 1], ['E4', 3],
  ['A4', 2], ['A4', 1], ['C5', 1.5], ['B4', .5], ['A4', 1], ['G4', 1.5], ['A4', .5], ['G4', 1], ['E4', 3],
  ['D5', 2], ['D5', 1], ['F5', 1.5], ['D5', .5], ['B4', 1], ['C5', 3], ['E5', 3],
  ['C5', 1.5], ['G4', .5], ['E4', 1], ['G4', 1.5], ['F4', .5], ['D4', 1], ['C4', 6], [null, 6],
]
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const hertz = n => 440 * 2 ** ((SEMI[n[0]] + (Number(n[1]) - 4) * 12 - 9) / 12)
const BEAT = .62

export function soundscape(fireAt) {
  let ctx, master, wet, noise, wind, windTone, fire, box, bell, steps, sleigh
  let on = false, next = 0, index = 0, playing = false, lastToll = -99, popAt = 0

  function bus(send = 0) {
    const gain = ctx.createGain(), pan = ctx.createStereoPanner()
    gain.gain.value = 0
    gain.connect(pan).connect(master)
    if (send) { const s = ctx.createGain(); s.gain.value = send; pan.connect(s).connect(wet) }
    return { gain, pan }
  }
  const set = (b, volume, pan = 0, k = .12) => {
    b.gain.gain.setTargetAtTime(volume, ctx.currentTime, k)
    b.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), ctx.currentTime, k)
  }
  function loop(dest, type, hz, q, level = 1) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain()
    s.buffer = noise; s.loop = true
    f.type = type; f.frequency.value = hz; f.Q.value = q
    g.gain.value = level
    s.connect(f).connect(g).connect(dest.gain)
    s.start(0, Math.random() * 3)
    return f
  }
  function tone(dest, hz, t, length, level, type = 'sine') {
    const o = ctx.createOscillator(), g = ctx.createGain()
    o.type = type
    o.frequency.value = hz
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(level, t + .004)
    g.gain.exponentialRampToValueAtTime(.00001, t + length)
    o.connect(g).connect(dest.gain)
    o.start(t)
    o.stop(t + length + .05)
  }
  function grain(dest, t, length, level, hz, q = 1) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain()
    s.buffer = noise
    f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = q
    g.gain.setValueAtTime(level, t)
    g.gain.exponentialRampToValueAtTime(.0001, t + length)
    s.connect(f).connect(g).connect(dest.gain)
    s.start(t, Math.random() * 4, length + .02)
  }
  function init() {
    ctx = new (window.AudioContext ?? window.webkitAudioContext)()
    master = ctx.createGain()
    master.gain.value = .8
    master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination)
    noise = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate)
    const w = noise.getChannelData(0)
    for (let i = 0; i < w.length; i++) w[i] = Math.random() * 2 - 1
    const space = ctx.createBuffer(2, ctx.sampleRate * 2.4, ctx.sampleRate)
    for (let c = 0; c < 2; c++) {
      const d = space.getChannelData(c)
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / ctx.sampleRate * 2.9)
    }
    wet = ctx.createConvolver()
    wet.buffer = space
    const back = ctx.createGain()
    back.gain.value = .32
    wet.connect(back).connect(master)
    wind = bus(); fire = bus(.1); box = bus(.6); bell = bus(.8); steps = bus(); sleigh = bus(.4)
    windTone = loop(wind, 'bandpass', 340, .5)
    loop(wind, 'bandpass', 1150, 2.2, .16)
    loop(fire, 'lowpass', 190, .4, 1.3)
    loop(fire, 'bandpass', 620, .7, .22)
    set(steps, .55)
  }
  async function toggle(force) {
    if (!ctx) init()
    const want = force ?? !on
    if (want) await ctx.resume()
    else await ctx.suspend()
    on = ctx.state === 'running'
    return on
  }
  document.addEventListener('visibilitychange', () => { if (on) document.hidden ? ctx.suspend() : ctx.resume() })

  // 踩雪不是一声，是一串极短的冰晶碎裂叠在一声闷响上。
  function step(inside, pace) {
    if (!on) return
    const t = ctx.currentTime
    if (inside) { tone(steps, 92 + Math.random() * 20, t, .13, .3); grain(steps, t, .035, .1, 900); return }
    const n = 8 + Math.floor(Math.random() * 5)
    for (let i = 0; i < n; i++) grain(steps, t + i * .017 + Math.random() * .012, .03 + Math.random() * .035, .3 * (1 - i / n * .6) * pace, 1500 + Math.random() * 2600, 1.4)
    grain(steps, t, .12, .34 * pace, 260, .8)
  }
  function toll(time) {
    if (!on || time - lastToll < 6) return
    lastToll = time
    for (let k = 0; k < 3; k++) for (const [r, v, l] of [[.5, .3, 6], [1, .34, 4.6], [1.19, .2, 3.6], [1.5, .13, 3], [2, .16, 2.6], [2.67, .08, 1.5], [4.1, .04, .8]]) {
      tone(bell, 311 * r, ctx.currentTime + k * 1.9, l, v)
    }
  }
  function jingle() {
    if (!on) return
    for (let k = 0; k < 4; k++) for (let i = 0; i < 5; i++) tone(sleigh, 3900 + Math.random() * 3600, ctx.currentTime + k * .15 + Math.random() * .03, .16 + Math.random() * .16, .055)
  }
  function update(dt, time, p, level) {
    if (!on) return
    const away = (x, z) => {
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz)
      return [d, (Math.cos(p.yaw) * dx - Math.sin(p.yaw) * dz) / Math.max(3, d) * .8]
    }
    const gust = .62 + .24 * Math.sin(time * .31) + .14 * Math.sin(time * .83 + 1)
    set(wind, (p.inside ? .035 : .11) * gust, .25 * Math.sin(time * .17), .3)
    windTone.frequency.setTargetAtTime((p.inside ? 190 : 320) + 130 * gust, ctx.currentTime, .4)
    const [f, fp] = away(fireAt.x, fireAt.z)
    set(fire, (p.inside ? .5 : .12) / (1 + (f / 3.2) ** 2), fp)
    if (time > popAt && f < 14) {
      grain(fire, ctx.currentTime, .012 + Math.random() * .03, .5 + Math.random() * 1.5, 900 + Math.random() * 3400, 2)
      popAt = time + .03 + Math.random() ** 2 * .42
    }
    const [t, tp] = away(TREE.x, TREE.z)
    set(box, .3 * level / (1 + (t / 13) ** 2) * (p.inside ? .45 : 1), tp)
    const [c, cp] = away(CHURCH.x, CHURCH.z)
    set(bell, .42 / (1 + (c / 42) ** 2), cp)
    const [s, sp] = away(DOUDOU.x, DOUDOU.z)
    set(sleigh, .6 / (1 + (s / 5) ** 2), sp)
    if (level > .97) {
      if (!playing) { playing = true; next = ctx.currentTime + .6 }
      while (next < ctx.currentTime + .25) {
        const [name, beats] = SCORE[index]
        if (name) {
          const hz = hertz(name) * 2
          for (const [r, v, l] of [[1, .5, 2.3], [2.01, .13, 1.1], [3.98, .1, .5], [6.3, .035, .16]]) tone(box, hz * r, next, l, v)
          if (beats >= 2) tone(box, hz / 2, next, 2.4, .17)
        }
        next = Math.max(next, ctx.currentTime - .1) + beats * BEAT
        index = (index + 1) % SCORE.length
      }
    }
  }
  return { toggle, update, step, toll, jingle, active: () => on }
}
