import * as THREE from 'three'
import { Batch, random } from './batch.js'
import { hearth } from './plan.js'

// Two crossed translucent sheets, with independently advected flame fronts.
const flame = /* glsl */`
  varying vec2 vUv;
  uniform float time;
  uniform float offset;
  float hash(vec2 p) {
    p = fract(p*vec2(213.12,443.71));
    p += dot(p,p+17.17);
    return fract(p.x*p.y);
  }
  float n(vec2 p) {
    vec2 i = floor(p), f = fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i), hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
  }
  void main() {
    vec2 uv = vUv;
    float t = time*1.78+offset;
    float turbulence = n(vec2(uv.x*7.2, uv.y*3.5-t));
    uv.x += (.02+uv.y*.13)*(turbulence-.5) + .044*uv.y*sin(t*3.);
    vec2 p = vec2(uv.x*11.,uv.y*2.7-t*1.43);
    float field = n(p) + .42*n(p*2.13-t*.4) + .21*n(p*4.3);
    float falloff = 1. - 4.*(uv.x-.5)*(uv.x-.5);
    float heat = falloff*(1.02-uv.y) + .59*(field-.86) + .3*(turbulence-.5);
    float mask = smoothstep(.24,.59,heat) * smoothstep(.0,.13,uv.y) *
      (1. - smoothstep(.86,1.,uv.y)) * smoothstep(.02,.28,falloff);
    vec3 col = mix(vec3(1.15,.05,.01), vec3(2.4,.55,.04), smoothstep(.3,.78,heat));
    col += vec3(1.15,1.02,.22)*smoothstep(.78,1.16,heat);
    gl_FragColor = vec4(col,mask);
  }`

export function fireplace(m, glows) {
  const b = new Batch(), rng = random(658)
  const stone = [0x9a8984, 0xa39181, 0xb69d84, 0x8f7f77, 0xbbac9c, 0x978679]
  const brick = (x,y,z,w,h,d) => b.box(m.stone, stone[Math.floor(rng()*stone.length)],
    [x,y,z], [w-.009,h-.008,d], [(rng()-.5)*.029,0,(rng()-.5)*.026])
  b.box(m.stone, 0x3f3027, [0,1.04,-.34], [2.5,2.38,.44])
  for (let i = 0; i < 8; i++) {
    for (const k of [-1,1]) brick(k*1.04,.13+i*.244,.08,.46,.243,.94+rng()*.051)
    const count = i%2 ? 5 : 4
    for (let j = 0; j < count; j++) {
      b.box(m.stone, 0x443229, [((j+.5)/count-.5)*1.66,.13+i*.244,-.09],
        [1.66/count-.012,.23,.105])
    }
  }
  for (let j = 0; j < 6; j++) brick((j-2.5)*.5,.068,.1,.5,.337,1.24)
  for (let i = 0; i <= 10; i++) {
    const a = (i-5)*.205
    b.box(m.stone, stone[i%6], [1.05*Math.sin(a),.93 + Math.cos(a)*.92,.302],
      [.225,.439,.568],[0,0,-a])
  }
  b.box(m.timber, 0x804727, [0,2.13,.05], [2.98,.227,1.32])
  b.box(m.snow, 0xfffafa, [0,2.272,.02], [3.03,.123,1.32])
  for (let i = 0; i < 9; i++) {
    const w = Math.max(1.12, 2.4 - i*.37)
    for (let j = 0; j < 3; j++) brick((j-1)*w/3,2.409+i*.244,-.1,w/3,.244,.772)
  }
  brick(0,4.53,-.1,1.31,.19,.918)
  b.ball(m.snow, 0xffffff, [0,4.643,-.1], [.756,.177,.568])
  for (let i = 0; i < 37; i++) {
    const x = (i/36-.5)*2.8, y = 2.18 + .107*Math.cos(i*.35)
    b.ball(m.paint, i%2 ? 0x1e4b2e : 0x34633a, [x,y,.728], [.145,.102,.116], 6, 4)
    if (i%4 === 0) b.ball(m.paint, 0xcc1724, [x,y,.831], [.056,.056,.056])
    if (i%3 === 1) {
      b.ball(m.light, [3.6,1.26,.31], [x,y-.055,.836], [.033,.033,.033])
      glows.push([...point(x,y-.055,.836), 0xff9d31, .37, .87])
    }
  }
  for (const k of [-1,1]) {
    const x = k*1.075
    b.rod(m.paint, 0xc22c29, [x,1.53,.678], [x,2.06,.685], .125, 12, .111)
    b.ball(m.paint, 0xc22c29, [x+k*.076,1.513,.692], [.208,.125,.123])
    b.rod(m.paint, 0xfff7dd, [x,1.93,.681], [x,2.075,.68], .15, 12)
    b.rod(m.iron, 0x2c2927, [k*.57,.21,.64], [k*.57,.66,.64], .037)
    b.ball(m.brass, 0xd89146, [k*.57,.667,.64], [.07,.07,.07])
  }
  for (let i = 0; i < 8; i++) {
    const a = [.58, .343+rng()*.24, rng()*.52], end = [-.58,.314+rng()*.28,.65-rng()*.44]
    b.rod(m.timber, 0x4b2615, a, end, .103, 8)
    b.rod(m.light, [2.3,.18,.01], [a[0],a[1]+.077,a[2]], [end[0],end[1]+.077,end[2]], .029, 5)
  }
  b.rod(m.iron, 0x322626, [-.68,.421,.66], [.68,.421,.66], .034)
  for (let i = 0; i < 90; i++) {
    const r = .012+rng()*.041
    b.ball(m.light, [1.3+rng()*2,.035+rng()*.29,.013], [rng()*1.39-.7,.265+rng()*.094,rng()*.5+.15], [r,r,r], 5, 3)
  }
  function point(x,y,z) {
    const { yaw } = hearth
    return [hearth.x + x*Math.cos(yaw) + z*Math.sin(yaw), y, hearth.z - x*Math.sin(yaw) + z*Math.cos(yaw)]
  }
  const root = b.finish()
  root.position.set(hearth.x, 0, hearth.z)
  root.rotation.y = hearth.yaw
  const time = { value: 0 }
  for (let i = 0; i < 2; i++) {
    const fire = new THREE.Mesh(new THREE.PlaneGeometry(1.65,1.31), new THREE.ShaderMaterial({
      uniforms: { time, offset: { value: 5.2*i } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: flame
    }))
    fire.position.set(0,1.023,.225+i*.167)
    fire.rotation.set(-.126*i,.14-.25*i,0)
    root.add(fire)
  }
  glows.push([...point(0,.787,.52),0xff7d18,2.6,.84])
  const light = new THREE.PointLight(0xff7c2b, 9, 6.9, 2)
  light.position.set(0,.925,.894)
  root.add(light)
  return {
    root, center: point(0, .8, .75), smoke: point(0,4.72,-.1),
    update(t) {
      time.value = t
      light.intensity = 9 + .81*Math.sin(t*9.1) + .6*Math.cos(t*5.23) + .45*Math.sin(t*22.53)
    }
  }
}
