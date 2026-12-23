/**
 * Filmic post-processing pipeline:
 *  - HalfFloat HDR render target + attached DepthTexture (zero extra geometry pass for AO)
 *  - Selective thresholded UnrealBloomPass (> 1.05 linear HDR so only real light sources bloom)
 *  - Split-tone ACES color grade (cold blue-green shadows, warm sodium highlights),
 *    optional depth-based screen-space AO (high tier), and subtle film grain.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import type { QualityConfig } from './quality';

const CinematicGradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    tDepth: { value: null as THREE.DepthTexture | null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uCameraNear: { value: 0.045 },
    uCameraFar: { value: 220 },
    uExposure: { value: 1.08 },
    uTime: { value: 0 },
    uGrain: { value: 0.022 },
    uAoStrength: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    #include <packing>
    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform vec2 uResolution;
    uniform float uCameraNear;
    uniform float uCameraFar;
    uniform float uExposure;
    uniform float uTime;
    uniform float uGrain;
    uniform float uAoStrength;
    varying vec2 vUv;

    float linearDepth(vec2 uv) {
      float z = texture2D(tDepth, uv).x;
      return -perspectiveDepthToViewZ(z, uCameraNear, uCameraFar);
    }

    // Fast single-pass screen-space depth occlusion (zero extra scene draw calls)
    float computeDepthAO(vec2 uv) {
      float d0 = linearDepth(uv);
      if (d0 > 65.0) return 1.0;
      vec2 px = 1.0 / uResolution;
      float rad = clamp(18.0 / max(d0, 1.5), 1.5, 9.0);
      float occ = 0.0;
      vec2 offs[8];
      offs[0] = vec2( 0.707,  0.707);
      offs[1] = vec2(-0.707,  0.707);
      offs[2] = vec2( 0.707, -0.707);
      offs[3] = vec2(-0.707, -0.707);
      offs[4] = vec2( 1.0,    0.0);
      offs[5] = vec2(-1.0,    0.0);
      offs[6] = vec2( 0.0,    1.0);
      offs[7] = vec2( 0.0,   -1.0);
      for (int i = 0; i < 8; i++) {
        float scale = (i < 4) ? 1.0 : 0.55;
        float ds = linearDepth(uv + offs[i] * px * rad * scale);
        float diff = d0 - ds;
        // Count nearby closer occluders (crevices, floor-wall corners), reject huge silhouette jumps
        float rangeCheck = smoothstep(1.35, 0.05, abs(diff));
        occ += smoothstep(0.03, 0.28, diff) * rangeCheck;
      }
      return 1.0 - clamp((occ / 8.0) * uAoStrength, 0.0, 0.52);
    }

    vec3 acesFilm(vec3 x) {
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec3 col = texture2D(tDiffuse, vUv).rgb;

      if (uAoStrength > 0.001) {
        col *= computeDepthAO(vUv);
      }

      // Exposure + ACES filmic tone curve
      col *= uExposure;
      col = acesFilm(col);

      // Split-tone grade: cold blue-green shadows vs warm sodium highlights
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 shadowTint = vec3(0.90, 1.01, 1.08);
      vec3 highTint = vec3(1.06, 1.01, 0.93);
      col *= mix(shadowTint, highTint, smoothstep(0.06, 0.72, lum));

      // Gentle filmic contrast while keeping near-black silhouettes legible
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.14);

      // Subtle animated film grain (strongest in dark-mids, clean in pitch-black skies & brights)
      if (uGrain > 0.0001) {
        float g = hash12(gl_FragCoord.xy + fract(uTime * 17.3) * 1000.0) - 0.5;
        float grainMask = smoothstep(0.015, 0.14, lum) * (1.0 - smoothstep(0.55, 0.95, lum));
        col += g * uGrain * (0.14 + 0.86 * grainMask);
      }

      col = clamp(col, 0.0, 1.0);
      // Linear to sRGB output
      col = pow(col, vec3(1.0 / 2.2));
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export class PostProcess {
  private composer: EffectComposer;
  private renderTarget: THREE.WebGLRenderTarget;
  private depthTex: THREE.DepthTexture | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private gradePass: ShaderPass;

  constructor(
    private renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera,
    private quality: QualityConfig,
  ) {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const w = Math.max(1, size.x);
    const h = Math.max(1, size.y);

    if (quality.ao) {
      this.depthTex = new THREE.DepthTexture(w, h);
      this.depthTex.type = THREE.UnsignedIntType;
    }

    this.renderTarget = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      ...(this.depthTex ? { depthTexture: this.depthTex } : {}),
      samples: quality.ao || quality.tier === 'low' ? 0 : 4,
    });

    this.composer = new EffectComposer(renderer, this.renderTarget);
    this.composer.setPixelRatio(renderer.getPixelRatio());
    this.composer.setSize(innerWidth, innerHeight);

    const renderPass = new RenderPass(scene, camera);
    this.composer.addPass(renderPass);

    if (quality.bloom) {
      // High threshold (1.08) ensures ONLY real HDR light sources / emissives bloom — zero washout!
      const bw = Math.max(1, Math.round(innerWidth * quality.bloomScale));
      const bh = Math.max(1, Math.round(innerHeight * quality.bloomScale));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(bw, bh), 0.32, 0.42, 1.08);
      this.composer.addPass(this.bloomPass);
    }

    this.gradePass = new ShaderPass(CinematicGradeShader);
    this.gradePass.uniforms.tDepth.value = this.depthTex;
    this.gradePass.uniforms.uResolution.value.set(w, h);
    this.gradePass.uniforms.uCameraNear.value = camera.near;
    this.gradePass.uniforms.uCameraFar.value = camera.far;
    this.gradePass.uniforms.uExposure.value = 1.08;
    this.gradePass.uniforms.uGrain.value = quality.grain ? 0.019 : 0.0;
    this.gradePass.uniforms.uAoStrength.value = quality.ao ? 0.72 : 0.0;
    this.composer.addPass(this.gradePass);
  }

  resize(width: number, height: number) {
    const dpr = this.renderer.getPixelRatio();
    const w = Math.max(1, Math.floor(width * dpr));
    const h = Math.max(1, Math.floor(height * dpr));
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);
    if (this.bloomPass) {
      this.bloomPass.resolution.set(
        Math.max(1, Math.round(width * this.quality.bloomScale)),
        Math.max(1, Math.round(height * this.quality.bloomScale)),
      );
    }
    this.gradePass.uniforms.uResolution.value.set(w, h);
  }

  dispose() {
    for (const pass of this.composer.passes) pass.dispose();
    this.composer.dispose();
  }
  render(time: number, brightness = 1) {
    this.gradePass.uniforms.uExposure.value = 1.08 * brightness;
    this.gradePass.uniforms.uTime.value = time;
    this.gradePass.uniforms.uCameraNear.value = this.camera.near;
    this.gradePass.uniforms.uCameraFar.value = this.camera.far;
    this.composer.render();
  }
}
