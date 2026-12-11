import * as THREE from 'three'

function seededNoise(index: number) {
  let value = (index + 1) * 0x45d9f3b
  value = ((value >>> 16) ^ value) * 0x45d9f3b
  value = ((value >>> 16) ^ value) * 0x45d9f3b
  return ((value >>> 16) ^ value) >>> 0
}

export function createOriginalDoorMicroSurface() {
  const size = 128
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const index = y * size + x
      const random = seededNoise(index)
      const stipple = (random & 31) - 15
      const brushed = Math.sin(y * 0.72) * 4 + Math.sin(y * 0.13 + x * 0.025) * 3
      const scratch = x % 43 === 0 && ((random >>> 8) & 7) === 0 ? -28 : 0
      const value = THREE.MathUtils.clamp(Math.round(176 + stipple + brushed + scratch), 96, 224)
      const offset = index * 4
      data[offset] = value
      data[offset + 1] = value
      data[offset + 2] = value
      data[offset + 3] = 255
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
  texture.name = 'soyverse-original-door-powder-coat'
  texture.colorSpace = THREE.NoColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(4, 9)
  texture.minFilter = THREE.LinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

export function createOriginalDoorSurfaceMaterial(
  source: THREE.MeshStandardMaterial,
  meshName: string,
  microSurface: THREE.Texture
) {
  const isHandle = source.name === 'BlackPlastic' && !/^SM_00_011(?:_|$)/.test(meshName)
  const material = new THREE.MeshPhysicalMaterial({
    name: 'soyverse-baked-black-surface:' + source.name,
    color: source.color.clone().multiplyScalar(isHandle ? .23 : .50),
    map: source.map,
    normalMap: source.normalMap,
    normalScale: source.normalScale.clone(),
    aoMap: source.aoMap,
    lightMap: source.lightMap,
    side: THREE.DoubleSide,
    metalness: source.metalness,
    roughness: source.roughness,
    clearcoat: isHandle ? .24 : .10,
    clearcoatRoughness: isHandle ? .26 : .51,
    bumpMap: isHandle ? null : microSurface,
    bumpScale: .006,
    specularIntensity: isHandle ? .45 : .32
  })
  return material
}
