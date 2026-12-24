import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export interface PostProcessingSystem {
  composer: EffectComposer;
  bloomPass: UnrealBloomPass;
  resize: (width: number, height: number) => void;
  render: (elapsed?: number) => void;
  getSceneStats: () => { drawCalls: number; triangles: number };
}

const FilmicGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb;

      // 1. Subtle Nordic Cinema Split-Toning (cool cyan-blue deep shadows + rich golden-warm highlights)
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 shadowTint = vec3(0.95, 0.99, 1.06);
      vec3 highlightTint = vec3(1.03, 1.00, 0.95);
      col *= mix(shadowTint, highlightTint, smoothstep(0.12, 0.75, lum));

      // 2. Gentle filmic micro-contrast S-curve
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.14);

      // 3. Natural optical lens vignette framing the snowy courtyard
      vec2 centered = vUv - 0.5;
      float vig = 1.0 - dot(centered, centered) * 0.42;
      col *= clamp(vig, 0.72, 1.0);

      // 4. Ultra-fine cinema grain eliminating 8-bit sky & fog banding
      float grain = (hash12(vUv * 1200.0 + fract(uTime)) - 0.5) * 0.014;
      col = clamp(col + grain, 0.0, 1.0);

      gl_FragColor = vec4(col, tex.a);
    }
  `,
};

export function createPostProcessing(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  isMobile: boolean
): PostProcessingSystem {
  const width = window.innerWidth;
  const height = window.innerHeight;

  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);

  let sceneDrawCalls = 0;
  let sceneTriangles = 0;
  const originalRender = renderPass.render.bind(renderPass);
  renderPass.render = (r, writeBuffer, readBuffer, deltaTime, maskActive) => {
    originalRender(r, writeBuffer, readBuffer, deltaTime, maskActive);
    sceneDrawCalls = r.info.render.calls;
    sceneTriangles = r.info.render.triangles;
  };

  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(width, height),
    isMobile ? 0.28 : 0.38,
    0.56,
    0.88
  );
  composer.addPass(bloomPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  const gradePass = new ShaderPass(FilmicGradeShader);
  composer.addPass(gradePass);

  function resize(w: number, h: number) {
    composer.setSize(w, h);
    bloomPass.resolution.set(w, h);
  }

  function render(elapsed = 0) {
    gradePass.uniforms.uTime.value = elapsed;
    composer.render();
  }

  function getSceneStats() {
    return { drawCalls: sceneDrawCalls, triangles: sceneTriangles };
  }

  return { composer, bloomPass, resize, render, getSceneStats };
}
