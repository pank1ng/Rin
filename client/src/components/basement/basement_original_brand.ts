import * as THREE from 'three'
import { SOYVERSE_MARK_HEIGHT, SOYVERSE_MARK_PATH, SOYVERSE_MARK_WIDTH } from './basement_brand_wordmark'

export function createSoyVerseBrandSign(source: THREE.Mesh) {
  const canvas = document.createElement('canvas')
  // Original GLB mask: 2880 × 424. This is the same aspect ratio at half size.
  canvas.width = 1440
  canvas.height = 212
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  const path = new Path2D(SOYVERSE_MARK_PATH)
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.scale((canvas.width - 28) / SOYVERSE_MARK_WIDTH, (canvas.height - 15) / SOYVERSE_MARK_HEIGHT)
  ctx.translate(-SOYVERSE_MARK_WIDTH / 2, -SOYVERSE_MARK_HEIGHT / 2)
  ctx.lineJoin = 'round'
  ctx.strokeStyle = 'rgba(255,255,255,.1)'
  ctx.lineWidth = 1.35
  ctx.stroke(path)
  ctx.strokeStyle = 'rgba(255,255,255,.38)'
  ctx.lineWidth = .7
  ctx.stroke(path)
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = .3
  ctx.stroke(path)
  const texture = new THREE.CanvasTexture(canvas)
  // glTF's UVs put +Z at image v=1. A DOM canvas is already top-origin.
  texture.flipY = false
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter

  const material = new THREE.ShaderMaterial({
    uniforms: { uGlyph: { value: texture }, uExposure: { value: 10 } },
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uGlyph;
      uniform float uExposure;
      varying vec2 vUv;
      void main() {
        float mask = texture2D(uGlyph, vUv).a;
        if (mask < 0.015) discard;
        vec2 cell = floor(gl_FragCoord.xy * 0.5);
        float checker = mod(cell.x + cell.y, 2.0);
        vec3 light = vec3(uExposure * mix(0.54, 1.0, checker));
        gl_FragColor = vec4(light, mask);
      }
    `
  })
  source.material = material
  source.visible = true
  return { material, texture }
}
