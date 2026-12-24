import * as THREE from 'three'

const vertex = 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}'

const air = /* glsl */`
  uniform sampler2D frame, zBuffer;
  uniform highp sampler2DShadow shadow;
  uniform mat4 lightFromView, fromView;
  uniform vec2 planes, pixel, lens;
  uniform vec3 toMoon;

  // Reconstruct the centre of the texel actually sampled, not the location in
  // the half-resolution target. Otherwise a flat snowfield gets dark stripes.
  vec3 positionAt(vec2 uv) {
    ivec2 cell = clamp(ivec2(floor(uv / pixel + .01)), ivec2(0), textureSize(zBuffer,0)-1);
    float z = texelFetch(zBuffer, cell, 0).r;
    float depth = planes.x*planes.y/(planes.y-z*(planes.y-planes.x));
    return vec3(((vec2(cell)+.5)*pixel*2.-1.)*lens, -1.)*depth;
  }
  void main() {
    vec3 p = positionAt(vUv);
    vec3 n = cross(dFdx(p),dFdy(p));
    n *= inversesqrt(max(1.e-15, dot(n,n)));
    float rand = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))));
    float visibility = 1.;
    vec3 bounce = vec3(0.);
    if (-p.z < 32.) {
      float radius = clamp(.26/lens.y/(-p.z), pixel.y*3., .15);
      for (int i=0; i<8; i++) {
        float a = (rand+float(i))*2.4;
        vec2 uv = vUv + vec2(cos(a)*lens.y/lens.x,sin(a))*radius*(.16+.115*float(i));
        vec3 delta = positionAt(uv)-p;
        float len = max(.00001,length(delta));
        float facing = max(0., dot(delta,n)/len-.105);
        float influence = facing*(1.-smoothstep(.06,.95,len));
        visibility -= influence*.187;
        bounce += min(texture2D(frame,uv).rgb,vec3(2.3))*influence*.039;
      }
      visibility = mix(clamp(visibility,.39,1.), 1., smoothstep(14.,32.,-p.z));
    }
    vec3 ray = normalize(p);
    float stepLength = min(37.,length(p)) / 8.;
    float mist = 0., shafts = 0.;
    for (int i=0; i<8; i++) {
      vec4 samplePos = vec4((float(i)+rand)*stepLength*ray,1.);
      vec3 s = (lightFromView*samplePos).xyz;
      float height = (fromView*samplePos).y;
      float rho = exp(-.285*max(-2.,height)) * stepLength;
      mist += rho;
      if (all(greaterThan(s,vec3(0.))) && all(lessThan(s,vec3(1.)))) shafts += rho*texture(shadow,s);
    }
    float phase = pow(max(0., dot(mat3(fromView)*ray,toMoon)),14.);
    vec3 scatter = vec3(.08,.135,.22)*mist*.0033 + vec3(.38,.57,1.)*shafts*(.0011+.0042*phase);
    gl_FragColor = vec4(bounce+scatter, visibility*exp(-.0032*mist));
  }`

const meter = /* glsl */`
  uniform sampler2D frame;
  void main(){
    vec3 v = texture2D(frame,vUv).rgb;
    float l = log2(clamp(dot(v,vec3(.2126,.7152,.0722)),.009,3.7));
    float weight = 1.05 - smoothstep(.18,.76,length(vUv-.5))*.76;
    gl_FragColor=vec4(l*weight, weight,0.,1.);
  }`

const adapt = /* glsl */`
  uniform sampler2D frame, previous;
  uniform float dt;
  void main(){
    vec2 q=textureLod(frame,vec2(.5),6.).xy;
    float target=clamp(pow(.121/exp2(q.x/q.y),.58),.77,1.55);
    float old=texture2D(previous,vec2(.5)).r;
    float speed=target<old?3.15:1.18;
    float value=dt<0.?target:mix(old,target,1.-exp(-dt*speed));
    gl_FragColor=vec4(value);
  }`

const downsample = /* glsl */`
  uniform sampler2D frame;
  uniform vec2 texel;
  uniform bool first;
  vec3 tap(vec2 delta) {
    vec3 v = min(texture2D(frame,vUv+texel*delta).rgb,vec3(20.));
    float peak=max(v.r,max(v.g,v.b));
    return first ? v*max(0.,peak-.74)/(peak+.001) : v;
  }
  void main(){
    vec3 v=tap(vec2(0.))*.25;
    v += (tap(vec2(1.2,0.))+tap(vec2(-1.2,0.))+tap(vec2(0.,1.2))+tap(vec2(0.,-1.2)))*.125;
    v += (tap(vec2(.83,.83))+tap(vec2(-.83,.83))+tap(vec2(-.83,-.83))+tap(vec2(.83,-.83)))*.0625;
    gl_FragColor=vec4(v,1.);
  }`

const finish = /* glsl */`
  uniform sampler2D frame, field, exposure, g0, g1, g2, g3, g4;
  uniform float time;
  void main(){
    vec2 p = vUv-.5;
    float r2 = dot(p,p);
    vec2 uv=.5+p*(.988+.024*r2);
    vec4 light=texture2D(field,uv);
    vec3 rgb=texture2D(frame,uv).rgb;
    rgb.r=texture2D(frame,uv+.0013*p*r2).r;
    rgb.b=texture2D(frame,uv-.0013*p*r2).b;
    vec3 halo=texture2D(g0,uv).rgb*.092+texture2D(g1,uv).rgb*.14+
      texture2D(g2,uv).rgb*.17+texture2D(g3,uv).rgb*.193+texture2D(g4,uv).rgb*.18;
    rgb = rgb * light.a + light.rgb + halo * vec3(1.02,.93,.77);
    rgb *= texture2D(exposure,vec2(.5)).r * (1.06 - .79*r2);
    rgb = max(vec3(0.),rgb-vec3(.0017,.0018,.001));
    vec3 film = rgb*(1.55*rgb+.54)/(rgb*(1.55*rgb+1.)+.50);
    film = mix(film, vec3(1.),smoothstep(4.,13.,min(rgb.r,rgb.g))*.42);
    float grain=fract(52.982*fract(dot(gl_FragCoord.xy + fract(time)*532., vec2(.06711056,.00583715))))-.5;
    gl_FragColor=sRGBTransferOETF(vec4(film,1.));
    gl_FragColor.rgb += (.010+.012*(1.-film.g))*grain;
  }`

export function createFilm(renderer, camera, key, mobile) {
  const gl = renderer.getContext()
  const counts = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)
  const samples = mobile ? 0 : Math.max(0, ...Array.from(counts).filter(n => n <= 4))
  const make = (w = 1, h = 1, extra = {}) => new THREE.WebGLRenderTarget(w, h, {
    type: THREE.HalfFloatType, depthBuffer: false, ...extra
  })
  const frame = make(1,1,{
    depthBuffer: true, samples,
    depthTexture: new THREE.DepthTexture(1,1,THREE.UnsignedIntType)
  })
  const field = make(), glow = Array.from({ length: 5 }, () => make())
  const log = make(64,64,{ generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
  const exposure = [make(), make()]
  let current = 0, reset = true

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2,2))
  quad.frustumCulled = false
  const ortho = new THREE.OrthographicCamera(-1,1,1,-1,0,1)
  const pass = (fragment, values) => new THREE.ShaderMaterial({
    uniforms: Object.fromEntries(Object.entries(values).map(([k,value]) => [k, { value }])),
    depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: vertex, fragmentShader: 'varying vec2 vUv;\n' + fragment
  })
  const pixel = new THREE.Vector2(), lens = new THREE.Vector2()
  const lightFromView = new THREE.Matrix4(), toMoon = new THREE.Vector3()
  const gather = pass(air, { frame: frame.texture, zBuffer: frame.depthTexture, shadow: null, pixel, lens,
    planes: new THREE.Vector2(camera.near, camera.far), lightFromView, fromView: camera.matrixWorld, toMoon })
  const measure = pass(meter, { frame: frame.texture })
  const adjust = pass(adapt, { frame: log.texture, previous: null, dt: 0 })
  const blur = pass(downsample, { frame: null, first: false, texel: new THREE.Vector2() })
  const final = pass(finish, {
    frame: frame.texture, field: field.texture, exposure: null, time: 0,
    ...Object.fromEntries(glow.map((g,i) => ['g'+i,g.texture]))
  })
  function blit(shader, dest) {
    quad.material = shader
    renderer.setRenderTarget(dest)
    renderer.render(quad, ortho)
  }
  function resize(width, height) {
    renderer.setSize(width, height, false)
    frame.setSize(width, height)
    pixel.set(1/width, 1/height)
    field.setSize(Math.ceil(width/2), Math.ceil(height/2))
    glow.forEach((g,i) => g.setSize(Math.max(1,width >> (i+1)), Math.max(1,height >> (i+1))))
    reset = true
  }
  function render(scene, t, dt) {
    renderer.info.reset()
    renderer.setRenderTarget(frame)
    renderer.render(scene, camera)
    lens.set(1/camera.projectionMatrix.elements[0], 1/camera.projectionMatrix.elements[5])
    lightFromView.multiplyMatrices(key.shadow.matrix, camera.matrixWorld)
    toMoon.subVectors(key.position,key.target.position).normalize()
    gather.uniforms.shadow.value = key.shadow.map.depthTexture
    blit(gather, field)
    if (reset || dt > 0) {
      blit(measure, log)
      adjust.uniforms.dt.value = reset ? -1 : dt
      adjust.uniforms.previous.value = exposure[current].texture
      current = 1-current
      blit(adjust, exposure[current])
      reset = false
    }
    let from = frame
    for (const g of glow) {
      blur.uniforms.frame.value = from.texture
      blur.uniforms.first.value = from === frame
      blur.uniforms.texel.value.set(1/from.width, 1/from.height)
      blit(blur, g)
      from = g
    }
    final.uniforms.time.value = t
    final.uniforms.exposure.value = exposure[current].texture
    blit(final, null)
  }
  return { resize, render, samples, resetExposure() { reset = true } }
}
