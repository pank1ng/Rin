import * as THREE from 'three'
import { isOriginalEnvironmentMaterial } from './basement_original_material'

export const POSTER_SLOTS = {
  'services-wall': { node: 'SM_00_000', material: 'TX_PosterTato' },
  'upstairs-gallery': { node: 'SM_04_1', material: 'MTL_Pictures' }
} as const
export type BasementPosterSlot = keyof typeof POSTER_SLOTS
// These are texture sheets; preserve the original UV layout when replacing artwork.
export const BASEMENT_POSTERS: Partial<Record<BasementPosterSlot, string>> = {}

export function replacePosterMap(material: THREE.Material, texture: THREE.Texture) {
  if (!isOriginalEnvironmentMaterial(material) || !material.defines.USE_MAP && material.defines.USE_MAP !== '') return
  texture.colorSpace = THREE.SRGBColorSpace
  texture.flipY = false
  texture.needsUpdate = true
  material.uniforms.map.value = texture
}

export function createUpstairsStudioPlaque() {
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = '#242220'
  ctx.fillRect(0, 0, 640, 128)
  ctx.strokeStyle = '#9e774e'
  ctx.strokeRect(12, 12, 616, 104)
  ctx.fillStyle = '#d2a270'
  ctx.font = '600 47px monospace'
  ctx.fillText('02  /  ARCHIVE', 35, 66)
  ctx.fillStyle = '#797068'
  ctx.font = '21px monospace'
  ctx.fillText('S O Y V E R S E   /   S T U D I O', 38, 98)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  const geometry = new THREE.PlaneGeometry(.76, .152)
  const material = new THREE.MeshBasicMaterial({ map: tex })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'SOYVERSE_UPSTAIRS_ARCHIVE_PLAQUE'
  // BLOG side of the shared concrete wall; not in any exhibit slot.
  mesh.position.set(8.35, 5.57, -18.84)
  mesh.rotation.y = Math.PI / 2
  return { mesh, dispose() { mesh.removeFromParent(); geometry.dispose(); material.dispose(); tex.dispose() } }
}

