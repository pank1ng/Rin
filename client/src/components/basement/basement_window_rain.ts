import * as THREE from 'three'

// Source coordinates: the street-side glazing reaches Z=-5.757 and the
// rear glazing sits at Z=-29.199. Both volumes begin beyond the exterior face.
const VOLUMES = [
  { name: 'front', min: [-8, -3.5, -5.34], size: [28, 14, 10], cells: [25, 17, 10] },
  { name: 'rear', min: [-8, -2.5, -40.2], size: [30, 16, 10.55], cells: [30, 18, 9] }
] as const

function seededRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function createWindowRain() {
  const group = new THREE.Group()
  group.name = 'SOYVERSE_OUTDOOR_RAIN_STREAKS'
  group.visible = false
  const clock = { value: 0 }
  const amount = { value: 0 }

  const streaks = VOLUMES.map((volume, index) => {
    const random = seededRandom(61901 + index * 23063)
    const [nx, ny, nz] = volume.cells
    const count = nx * ny * nz
    const drops = new Float32Array(count * 4)
    // Jitter one seed per cell so the field has no clumps, bands or tiled repeat.
    for (let i = 0; i < count; i++) {
      const offset = i * 4
      drops[offset] = (i % nx + random()) / nx
      drops[offset + 1] = (Math.floor(i / nx) % ny + random()) / ny
      drops[offset + 2] = (Math.floor(i / (nx * ny)) + random()) / nz
      drops[offset + 3] = random()
    }

    const geometry = new THREE.InstancedBufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([
      -1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0
    ], 3))
    geometry.setIndex([0, 1, 2, 2, 1, 3])
    geometry.setAttribute('aDrop', new THREE.InstancedBufferAttribute(drops, 4))
    geometry.instanceCount = count
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: clock,
        uRain: amount,
        uMin: { value: new THREE.Vector3(...volume.min) },
        uSize: { value: new THREE.Vector3(...volume.size) }
      },
      transparent: true,
      side: THREE.DoubleSide,
      depthTest: true,
      depthWrite: false,
      toneMapped: false,
      vertexShader: `
        attribute vec4 aDrop;
        uniform vec3 uMin, uSize;
        uniform float uTime;
        varying vec2 vStreak;
        varying float vAlpha;

        void main() {
          float seed = aDrop.w;
          float velocity = mix(5.8, 10.8, seed);
          float drift = mix(0.4, 1.05, fract(seed * 31.37));
          vec3 cell = aDrop.xyz;
          cell.x = fract(cell.x - uTime * drift / uSize.x);
          cell.y = fract(cell.y - uTime * velocity / uSize.y);
          vec3 head = uMin + cell * uSize;
          float lengthInWorld = mix(0.052, 0.21, fract(seed * 17.19));
          vec3 tail = head + vec3(drift / velocity, 1.0, 0.0) * lengthInWorld;
          vec4 viewHead = modelViewMatrix * vec4(head, 1.0);
          vec4 viewTail = modelViewMatrix * vec4(tail, 1.0);
          vec2 viewAxis = viewTail.xy - viewHead.xy;
          vec2 viewAcross = vec2(viewAxis.y, -viewAxis.x) / max(length(viewAxis), 0.0001);
          float halfWidth = mix(0.0032, 0.0085, fract(seed * 23.71)) * length(modelViewMatrix[0].xyz);
          vec4 viewPos = mix(viewHead, viewTail, position.y);
          viewPos.xy += viewAcross * position.x * halfWidth;
          gl_Position = projectionMatrix * viewPos;
          vStreak = position.xy;
          vAlpha = mix(0.19, 0.6, fract(seed * 47.81));
        }
      `,
      fragmentShader: `
        varying vec2 vStreak;
        varying float vAlpha;
        uniform float uRain;
        void main() {
          // Narrow stroke with a weak tail, not a sprite or a tiled alpha field.
          float across = 1.0 - smoothstep(0.0, 1.0, abs(vStreak.x));
          float along = smoothstep(0.0, 0.16, vStreak.y)
            * (1.0 - smoothstep(0.20, 1.0, vStreak.y));
          float alpha = across * along * vAlpha * uRain;
          if (alpha < 0.004) discard;
          gl_FragColor = vec4(0.49, 0.59, 0.72, alpha);
        }
      `
    })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = `OUTDOOR_RAIN_${volume.name.toUpperCase()}`
    mesh.frustumCulled = false
    mesh.renderOrder = 3
    group.add(mesh)
    return mesh
  })

  return {
    group,
    update(elapsed: number, intensity: number) {
      group.visible = intensity > 0.001
      clock.value = elapsed
      amount.value = THREE.MathUtils.clamp(intensity, 0, 1)
    },
    dispose() {
      group.removeFromParent()
      for (const mesh of streaks) {
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
    }
  }
}
