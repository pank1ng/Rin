import * as THREE from 'three'
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

export type PersonalExhibitSlot =
  | 'services-upper-left'
  | 'services-upper-center'
  | 'services-upper-right'
  | 'services-lower-left'
  | 'services-lower-center'
  | 'services-lower-right'

type ModelExhibit = {
  id: string
  kind: 'model'
  url: string
  slot: PersonalExhibitSlot
  rotation?: readonly [number, number, number]
  scale?: number
}

type ImageExhibit = {
  id: string
  kind: 'image'
  url: string
  slot: PersonalExhibitSlot
  scale?: number
}

export type PersonalExhibitDefinition = ModelExhibit | ImageExhibit

// Add future personal exhibits here. See:
// client/public/basement/exhibits/README.md
export const PERSONAL_EXHIBITS: readonly PersonalExhibitDefinition[] = []

type SlotDefinition = {
  position: readonly [number, number, number]
  rotation: readonly [number, number, number]
  maxSize: number
}

// Source-space anchors sampled from the now-cleared Services display cabinet.
// Models are automatically centred, placed on the shelf and fitted to maxSize.
export const PERSONAL_EXHIBIT_SLOTS: Record<PersonalExhibitSlot, SlotDefinition> = {
  'services-upper-left': { position: [1.95, 4.12, -11.55], rotation: [0, 0, 0], maxSize: 0.55 },
  'services-upper-center': { position: [1.95, 4.12, -12.55], rotation: [0, 0, 0], maxSize: 0.55 },
  'services-upper-right': { position: [1.95, 4.12, -13.55], rotation: [0, 0, 0], maxSize: 0.55 },
  'services-lower-left': { position: [1.95, 0.82, -7.25], rotation: [0, 0, 0], maxSize: 0.52 },
  'services-lower-center': { position: [1.95, 0.82, -8.05], rotation: [0, 0, 0], maxSize: 0.52 },
  'services-lower-right': { position: [1.95, 0.82, -8.85], rotation: [0, 0, 0], maxSize: 0.52 }
}

export type PersonalExhibitRuntime = {
  group: THREE.Group
  count: number
  dispose: () => void
}

function degreesToRadians(value: readonly [number, number, number]) {
  return value.map(component => THREE.MathUtils.degToRad(component)) as [number, number, number]
}

function fitModelToSlot(root: THREE.Object3D, slot: SlotDefinition, scaleMultiplier = 1) {
  const wrapper = new THREE.Group()
  const bounds = new THREE.Box3().setFromObject(root)
  const size = bounds.getSize(new THREE.Vector3())
  const largest = Math.max(size.x, size.y, size.z, 0.0001)
  root.scale.multiplyScalar(slot.maxSize / largest * scaleMultiplier)
  root.updateMatrixWorld(true)
  bounds.setFromObject(root)
  const center = bounds.getCenter(new THREE.Vector3())
  root.position.x -= center.x
  root.position.y -= bounds.min.y
  root.position.z -= center.z
  wrapper.add(root)
  wrapper.position.set(...slot.position)
  wrapper.rotation.set(...slot.rotation)
  return wrapper
}

export async function loadPersonalExhibits(
  gltfLoader: GLTFLoader,
  textureLoader: THREE.TextureLoader
): Promise<PersonalExhibitRuntime> {
  const group = new THREE.Group()
  group.name = 'SOYVERSE_PERSONAL_EXHIBITS'
  const disposables = new Set<THREE.Texture | THREE.Material | THREE.BufferGeometry>()

  await Promise.all(PERSONAL_EXHIBITS.map(async definition => {
    const slot = PERSONAL_EXHIBIT_SLOTS[definition.slot]
    if (definition.kind === 'model') {
      const gltf = await gltfLoader.loadAsync(definition.url)
      const root = gltf.scene
      root.name = `SOYVERSE_EXHIBIT_${definition.id}`
      root.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return
        disposables.add(object.geometry)
        const materials = Array.isArray(object.material) ? object.material : [object.material]
        materials.forEach(material => disposables.add(material))
        object.castShadow = false
        object.receiveShadow = false
      })
      const wrapper = fitModelToSlot(root, slot, definition.scale ?? 1)
      if (definition.rotation) wrapper.rotation.set(...degreesToRadians(definition.rotation))
      group.add(wrapper)
      return
    }

    const texture = await textureLoader.loadAsync(definition.url)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.needsUpdate = true
    disposables.add(texture)
    const image = texture.image as { width?: number; height?: number } | undefined
    const aspect = Math.max(0.25, Math.min(4, (image?.width ?? 1) / (image?.height ?? 1)))
    const maxSize = slot.maxSize * (definition.scale ?? 1)
    const width = aspect >= 1 ? maxSize : maxSize * aspect
    const height = aspect >= 1 ? maxSize / aspect : maxSize
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      side: THREE.DoubleSide,
      toneMapped: false
    })
    const geometry = new THREE.PlaneGeometry(width, height)
    disposables.add(material)
    disposables.add(geometry)
    const plane = new THREE.Mesh(geometry, material)
    plane.name = `SOYVERSE_EXHIBIT_${definition.id}`
    plane.position.set(slot.position[0] + 0.025, slot.position[1] + height * 0.5, slot.position[2])
    plane.rotation.set(0, Math.PI / 2, 0)
    group.add(plane)
  }))

  return {
    group,
    count: PERSONAL_EXHIBITS.length,
    dispose: () => disposables.forEach(value => value.dispose())
  }
}
