// Native Web Audio. Use exactly the same synthesis graph for the interactive
// walk and the sample-accurate, offline audio track of the rendered short.
function noise(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 2147483648 - 1
  }
}

export function soundscape(ctx, firePosition) {
  const rng = noise(251226)
  const out = ctx.createGain()
  out.gain.value = .76
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -13
  limiter.ratio.value = 3
  out.connect(limiter).connect(ctx.destination)

  function samples(seconds, generate) {
    const b = ctx.createBuffer(2, Math.floor(seconds * ctx.sampleRate), ctx.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const data = b.getChannelData(ch)
      const sample = generate()
      for (let i = 0; i < data.length; i++) data[i] = sample(i / b.sampleRate)
    }
    return b
  }
  function source(buffer, target, gain, when = 0, loop = true) {
    const src = ctx.createBufferSource(), vol = ctx.createGain()
    src.buffer = buffer
    src.loop = loop
    vol.gain.value = gain
    src.connect(vol).connect(target)
    src.start(when)
    return { src, vol }
  }

  const breeze = samples(6, () => {
    let low = 0, drift = 0
    return t => {
      low += (rng()-low)*.034
      drift += (low-drift)*.004
      return (low-drift) * (.61+.24*Math.sin(t*2*Math.PI/3)+.15*Math.sin(t*Math.PI))
    }
  })
  source(breeze, out, .32)
  const flames = samples(5, () => {
    let coal = 0, ember = 0, crack = 0, body = 0
    return () => {
      if (rng() > .99934) crack = .11 + .68*Math.pow(rng(),2)
      crack *= .988
      coal += (rng()-coal)*.035
      ember += (rng()-ember)*.31
      body += (coal-body)*.004
      return (coal-body)*.8 + ember*.084 + rng()*crack
    }
  })
  const pan = ctx.createStereoPanner()
  pan.connect(out)
  const fire = source(flames, pan, 0).vol

  function position(p, t = ctx.currentTime) {
    const dx = firePosition[0]-p.x, dz = firePosition[2]-p.z
    const dist = Math.hypot(dx,dz)
    const target = .014 + 1.07 / (1+(dist/3.6)**2)
    fire.gain.setTargetAtTime(target, t, .12)
    pan.pan.setTargetAtTime(.81*(Math.cos(p.yaw)*dx+Math.sin(p.yaw)*dz)/Math.max(1,dist), t, .13)
    return target
  }

  const crunch = samples(.405, () => {
    let bass = 0, mid = 0, pebble = 0
    return t => {
      if (rng() > .979) pebble = Math.abs(rng())
      pebble *= .976
      bass += (rng()-bass)*.036
      mid += (rng()-mid)*.167
      const heel = Math.exp(-t*22), toe = Math.exp(-Math.abs(t-.113)*19)
      return (1-Math.exp(-t*95))*(heel+toe*.66)*(bass*2.9+mid*.59+pebble*rng()*.37)
    }
  })
  function step(t = ctx.currentTime) {
    const { src } = source(crunch, out, .39+.043*rng(), t, false)
    src.playbackRate.value = .93+.14*rng()
  }
  function bell(freq, time, gain) {
    for (const [ratio, fraction, decay] of [[1,1,1.94],[2.01,.42,1.07],[2.76,.23,.46],[4.16,.13,.34],[5.43,.06,.22]]) {
      const osc = ctx.createOscillator(), env = ctx.createGain()
      osc.frequency.value = freq*ratio
      env.gain.setValueAtTime(0, time)
      env.gain.linearRampToValueAtTime(gain*fraction, time+.006)
      env.gain.exponentialRampToValueAtTime(.000015, time+decay)
      osc.connect(env).connect(out)
      osc.start(time)
      osc.stop(time+decay+.02)
    }
  }
  function ring(t = ctx.currentTime) {
    bell(659.25,t,.096)
    bell(987.77,t+.19,.075)
    bell(1318.51,t+.54,.054)
    bell(1975.53,t+.565,.019)
    bell(987.77,t+.91,.032)
  }
  return { position, ring, step, out }
}

export function audioControl(fire) {
  let ctx, graph, active = false, nextBell = 0, nextMix = 0
  async function toggle(player) {
    if (!ctx) {
      const Context = window.AudioContext || window.webkitAudioContext
      ctx = new Context()
      graph = soundscape(ctx, fire)
    }
    if (active) {
      await ctx.suspend()
      active = false
    } else {
      await ctx.resume()
      if (ctx.state !== 'running') throw Error('音频未启动')
      graph.position(player)
      graph.ring()
      nextBell = ctx.currentTime+17
      active = true
    }
    return active
  }
  document.addEventListener('visibilitychange', () => {
    if (!active) return
    if (document.hidden) ctx.suspend()
    else ctx.resume()
  })
  return {
    toggle,
    ring() { if (active) graph.ring() },
    step() { if (active) graph.step() },
    update(player) {
      if (!active || ctx.currentTime < nextMix) return
      graph.position(player)
      nextMix = ctx.currentTime+.049
      if (ctx.currentTime > nextBell) {
        graph.ring()
        nextBell = ctx.currentTime+21
      }
    }
  }
}
