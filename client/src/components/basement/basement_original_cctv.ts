import * as THREE from 'three'

// This monitor displays a view of the local 3D scene, not a camera device or
// a remote feed. Bake once, then apply the moving CRT interference in place.
export function createOriginalCctv(
  screen: THREE.Mesh,
  sourcePosition: (x: number, y: number, z: number) => THREE.Vector3
) {
  const size = 1024
  const target = new THREE.WebGLRenderTarget(size, size, {
    type: THREE.HalfFloatType,
    colorSpace: THREE.LinearSRGBColorSpace,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter
  })
  const camera = new THREE.PerspectiveCamera(100, 16 / 9, 0.1, 500)
  camera.position.copy(sourcePosition(8.4, 3.85, -6.4))
  camera.lookAt(sourcePosition(6.8, 3.2, -8.51))
  const material = new THREE.ShaderMaterial({
    uniforms: { uFrame: { value: target.texture }, uTime: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D uFrame;
      uniform float uTime;

      float noise(vec2 uv) {
        return fract(sin(dot(uv, vec2(12.9898, 78.233))) * 43758.5453);
      }

      void main() {
        float burst = step(0.58, noise(vec2(floor(uTime * 0.5))));
        vec2 jitter = vec2(noise(vec2(uTime * 0.3)), noise(vec2(uTime * 0.2)));
        vec2 uv = vUv + (jitter * 2.0 - 1.0) * 0.0005 * burst;
        uv.y = 1.0 - uv.y;
        vec3 color = texture2D(uFrame, uv).rgb;
        vec2 bleed = vec2(0.0, 0.001);
        color += (texture2D(uFrame, uv + bleed).rgb + texture2D(uFrame, uv - bleed).rgb) * 0.5;
        color *= 1.0 + sin(vUv.y * 460.8 - uTime * 15.0) * 0.35;
        color += noise(vUv + uTime * 5.0) * 0.15;
        color += sin(vUv.y * 10.0 + uTime * 10.0) * 0.02;
        gl_FragColor = vec4(vec3(dot(color, vec3(0.299, 0.587, 0.114)) * 2.694), 1.0);
      }
    `,
    toneMapped: false
  })
  screen.material = material
  let baked = false

  return {
    update(renderer: THREE.WebGLRenderer, scene: THREE.Scene, time: number) {
      material.uniforms.uTime.value = time
      if (baked) return
      const previous = renderer.getRenderTarget()
      const previouslyVisible = screen.visible
      screen.visible = false
      try {
        renderer.setRenderTarget(target)
        renderer.render(scene, camera)
        baked = true
      } finally {
        screen.visible = previouslyVisible
        renderer.setRenderTarget(previous)
      }
    },
    dispose() {
      target.dispose()
      material.dispose()
    }
  }
}
