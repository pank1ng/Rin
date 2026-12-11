import * as THREE from 'three'
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js'
import { ORIGINAL_POSTPROCESSING } from './basement_original_config'

// Bright emitters are sampled from the ungraded scene into a half-resolution
// checkerboard. Color grading consumes this separately, after tone mapping.
export class BasementOriginalBloomPass extends Pass {
  private readonly target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    colorSpace: THREE.LinearSRGBColorSpace,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false
  })
  readonly resolution = new THREE.Vector2(1, 1)
  readonly size = new THREE.Vector2(1, 1)
  readonly texture = this.target.texture

  private readonly material = new THREE.ShaderMaterial({
    uniforms: {
      uScene: { value: null as THREE.Texture | null },
      uResolution: { value: this.resolution },
      uStrength: { value: Number(ORIGINAL_POSTPROCESSING.bloomStrength) },
      uRadius: { value: Number(ORIGINAL_POSTPROCESSING.bloomRadius) },
      uThreshold: { value: Number(ORIGINAL_POSTPROCESSING.bloomThreshold) }
    },
    vertexShader: `
      void main() {
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uScene;
      uniform vec2 uResolution;
      uniform float uStrength;
      uniform float uRadius;
      uniform float uThreshold;

      float cellHash(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 456.21);
        return fract(p.x * p.y);
      }

      void main() {
        vec2 cell = floor(gl_FragCoord.xy);
        if (mod(cell.x + cell.y, 2.0) < 0.5) {
          gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
          return;
        }
        vec2 pixel = 1.0 / uResolution;
        vec2 uv = cell * 2.0 * pixel;
        float rotation = cellHash(uv) * 6.28318530718;
        float weightSum = 0.0;
        vec3 bloom = vec3(0.0);
        // 24-point Vogel disk; the center tap is deliberately omitted.
        for (int i = 1; i < 24; i++) {
          float radius = sqrt((float(i) + 0.5) / 24.0);
          float angle = float(i) * 2.399963229728653 + rotation;
          vec2 offset = vec2(cos(angle), sin(angle)) * radius * uRadius * pixel;
          float weight = 1.0 / max(length(offset), 0.001);
          vec3 sampleColor = texture2D(uScene, uv + pixel + offset).rgb;
          float luma = dot(sampleColor, vec3(0.2126, 0.7152, 0.0722));
          bloom += sampleColor * weight * step(uThreshold, luma);
          weightSum += weight;
        }
        gl_FragColor = vec4(bloom * uStrength / max(weightSum, 0.0001), 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
    toneMapped: false
  })
  private readonly quad = new FullScreenQuad(this.material)

  constructor() {
    super()
    this.needsSwap = false
  }

  setViewport(width: number, height: number) {
    this.resolution.set(width, height)
    this.size.set(Math.ceil(width / 2), Math.ceil(height / 2))
    this.target.setSize(this.size.x, this.size.y)
  }

  configure(strength: number, radius: number, threshold: number) {
    this.material.uniforms.uStrength.value = strength
    this.material.uniforms.uRadius.value = radius
    this.material.uniforms.uThreshold.value = threshold
    this.enabled = strength > 0.001
  }

  override render(renderer: THREE.WebGLRenderer, _write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    this.material.uniforms.uScene.value = read.texture
    renderer.setRenderTarget(this.target)
    this.quad.render(renderer)
  }

  override dispose() {
    this.target.dispose()
    this.material.dispose()
    this.quad.dispose()
  }
}
