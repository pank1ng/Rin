import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js'

type ActorTextureSet = {
  body: THREE.Texture
  faces: THREE.Texture
  arms: THREE.Texture
  comic: THREE.Texture
}

type CharacterIdentity = {
  faceId: number
  faceMorph: string
  bodyMorph?: string
  hairGeometry?: string
  lensGeometry?: string
}

type CharacterPlacement = {
  position: [number, number, number]
  rotationY: number
  animation: string
  initialTime?: number
}

const CHARACTER_IDENTITIES: readonly CharacterIdentity[] = [
  { faceId: 0, faceMorph: 'Jose-v2' },
  { faceId: 1, faceMorph: 'JJ-v2', bodyMorph: 'woman', hairGeometry: 'jj-hair', lensGeometry: 'jj-glass' },
  { faceId: 2, faceMorph: 'Flauta-v2', lensGeometry: 'flauta-glass' },
  { faceId: 3, faceMorph: 'Delfina-v2', bodyMorph: 'woman', hairGeometry: 'delfi-hair' },
  { faceId: 4, faceMorph: 'Facu-v2', lensGeometry: 'facu-glass' },
  { faceId: 5, faceMorph: 'Nat-v2', bodyMorph: 'woman', hairGeometry: 'nat-hair' },
  { faceId: 6, faceMorph: 'Lis-v2' },
  { faceId: 7, faceMorph: 'Kalu-v3', bodyMorph: 'woman', hairGeometry: 'kalu-hair' },
  { faceId: 8, faceMorph: 'Nico-v3' },
  { faceId: 9, faceMorph: 'Val-v2', bodyMorph: 'woman', hairGeometry: 'val-hair', lensGeometry: 'val-glass' }
]

// Source-space placements and clips recovered from the public home bundle.
const CHARACTER_PLACEMENTS: readonly CharacterPlacement[] = [
  { position: [2.62, 0.4, -10.16], rotationY: -40, animation: 'Home.01' },
  { position: [4.1, 0.34, -6.55], rotationY: 180, animation: 'Services.01' },
  { position: [3.32, 0.03, -16.57], rotationY: 70, animation: 'People.02.a', initialTime: 0.5 },
  { position: [4.55, 0.03, -17.53], rotationY: -20, animation: 'People.02.a' },
  { position: [3.1, 3.71, -27.42], rotationY: 80, animation: 'People.01.a' },
  { position: [6.57, 3.71, -24.7], rotationY: 80, animation: 'People.02.a' },
  { position: [12.39, 3.71, -27.23], rotationY: -90, animation: 'People.01.a' },
  { position: [9.21, 3.71, -17.97], rotationY: 30, animation: 'Blog.01' }
]

// Stable, non-repeating identities keep screenshots reproducible while retaining
// the same variety as the source's random draw without replacement.
const CHARACTER_IDENTITY_ORDER = [1, 4, 7, 2, 5, 8, 0, 6] as const
const FACE_GRID_SIZE = 4

function setMorph(mesh: THREE.Mesh, morphName?: string) {
  if (!mesh.morphTargetInfluences) return
  mesh.morphTargetInfluences.fill(0)
  if (!morphName || !mesh.morphTargetDictionary) return
  const index = mesh.morphTargetDictionary[morphName]
  if (typeof index === 'number') mesh.morphTargetInfluences[index] = 1
}

function makeTextureMaterial(
  texture: THREE.Texture,
  options: { alphaTest?: number; color?: number } = {}
) {
  return new THREE.MeshBasicMaterial({
    map: texture,
    color: options.color ?? 0xffffff,
    alphaTest: options.alphaTest ?? 0,
    side: THREE.FrontSide
  })
}

function prepareFaceTexture(source: THREE.Texture, faceId: number) {
  const texture = source.clone()
  texture.flipY = false
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.ClampToEdgeWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  texture.repeat.set(1 / FACE_GRID_SIZE, 1 / FACE_GRID_SIZE)
  texture.offset.set(
    (faceId % FACE_GRID_SIZE) / FACE_GRID_SIZE,
    Math.floor(faceId / FACE_GRID_SIZE) / FACE_GRID_SIZE
  )
  texture.updateMatrix()
  texture.needsUpdate = true
  return texture
}

export function createOriginalCharacterCrowd(
  gltf: GLTF,
  textures: ActorTextureSet,
  materialSink: Set<THREE.Material>,
  textureSink: Set<THREE.Texture>
) {
  const root = new THREE.Group()
  root.name = 'ORIGINAL_CHARACTER_CROWD'
  const mixers: THREE.AnimationMixer[] = []

  for (let placementIndex = 0; placementIndex < CHARACTER_PLACEMENTS.length; placementIndex += 1) {
    const placement = CHARACTER_PLACEMENTS[placementIndex]
    const identity = CHARACTER_IDENTITIES[CHARACTER_IDENTITY_ORDER[placementIndex]]
    const character = cloneSkeleton(gltf.scene)
    character.name = `ORIGINAL_CHARACTER_${placementIndex + 1}`
    character.visible = true
    character.position.set(...placement.position)
    character.rotation.y = THREE.MathUtils.degToRad(placement.rotationY)

    const faceTexture = prepareFaceTexture(textures.faces, identity.faceId)
    textureSink.add(faceTexture)

    character.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return
      object.visible = false
      object.frustumCulled = false

      let material: THREE.Material | null = null
      if (object.name === 'body') {
        object.visible = true
        setMorph(object, identity.bodyMorph)
        material = makeTextureMaterial(textures.body)
      } else if (object.name === 'head') {
        object.visible = true
        setMorph(object, identity.faceMorph)
        material = makeTextureMaterial(faceTexture, { alphaTest: 0.8 })
      } else if (object.name === 'arms') {
        object.visible = true
        setMorph(object, identity.bodyMorph)
        material = makeTextureMaterial(textures.arms)
      } else if (object.name === identity.hairGeometry) {
        object.visible = true
        material = makeTextureMaterial(faceTexture, { alphaTest: 0.8 })
      } else if (object.name === identity.lensGeometry) {
        object.visible = true
        material = new THREE.MeshBasicMaterial({ color: 0x080808 })
      } else if (object.name === 'Comic' && placement.animation.startsWith('Blog.')) {
        object.visible = true
        material = makeTextureMaterial(textures.comic)
      } else if (object.name === 'Phone' && placement.animation === 'Home.01') {
        object.visible = true
        material = new THREE.MeshBasicMaterial({ color: 0x060606 })
      }

      if (material) {
        object.material = material
        materialSink.add(material)
      }
    })

    const clip = THREE.AnimationClip.findByName(gltf.animations, placement.animation)
    if (clip) {
      const mixer = new THREE.AnimationMixer(character)
      const action = mixer.clipAction(clip)
      action.reset()
      action.time = placement.initialTime ?? 0
      action.play()
      mixers.push(mixer)
    }

    root.add(character)
  }

  return { root, mixers }
}

export function startOriginalPetAnimations(gltf: GLTF) {
  const mixers: THREE.AnimationMixer[] = []
  const definitions = [
    { rootName: 'PURE', clipName: 'PURE-Idle', timeScale: 1 },
    { rootName: 'BOSTON', clipName: 'BOSTON-Idle', timeScale: 0.4 }
  ] as const

  for (const definition of definitions) {
    const root = gltf.scene.getObjectByName(definition.rootName)
    const clip = THREE.AnimationClip.findByName(gltf.animations, definition.clipName)
    if (!root || !clip) continue
    const mixer = new THREE.AnimationMixer(root)
    const action = mixer.clipAction(clip)
    action.timeScale = definition.timeScale
    action.play()
    mixers.push(mixer)
  }

  return mixers
}
