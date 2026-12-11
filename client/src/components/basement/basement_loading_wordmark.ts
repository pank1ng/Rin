import * as THREE from 'three'
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js'
import { SOYVERSE_MARK_HEIGHT, SOYVERSE_MARK_PATH, SOYVERSE_MARK_WIDTH } from './basement_brand_wordmark'

// The 638 original logo segments form an isolated island at this Z. The
// solid/voxel mesh has no glyph geometry. Keep the GLB untouched on disk.
const SOURCE_SIGN_Z = -14.534951210021973
const SOURCE_SIGN_CENTER = [8.44075191, 2.60078776] as const
const SOURCE_SIGN_SIZE = [1.82523322, .25547671] as const

export function replaceLoadingWordmark(line: THREE.LineSegments) {
  const geometry = line.geometry
  const positions = geometry.getAttribute('position')
  const indices = geometry.getIndex()
  if (!positions || !indices) return null
  line.updateWorldMatrix(true, false)
  const vertex = new THREE.Vector3()
  const isSourceGlyph = (i: number) => {
    vertex.fromBufferAttribute(positions, i).applyMatrix4(line.matrixWorld)
    return Math.abs(vertex.z - SOURCE_SIGN_Z) < .0001
      && vertex.x > 7.50 && vertex.x < 9.38
      && vertex.y > 2.46 && vertex.y < 2.74
  }

  const roomIndices: number[] = []
  let removed = 0
  for (let i = 0; i < indices.count; i += 2) {
    const a = indices.getX(i)
    const b = indices.getX(i + 1)
    if (isSourceGlyph(a) && isSourceGlyph(b)) removed++
    else roomIndices.push(a, b)
  }
  if (!removed) return null
  geometry.setIndex(roomIndices)

  const svg = `<svg xmlns="http://www.w3.org/2000/svg"><path d="${SOYVERSE_MARK_PATH}"/></svg>`
  const { paths } = new SVGLoader().parse(svg)
  const outline: number[] = []
  const local = line.matrixWorld.clone().invert()
  const append = (point: THREE.Vector2) => {
    vertex.set(
      SOURCE_SIGN_CENTER[0] + (point.x / SOYVERSE_MARK_WIDTH - .5) * SOURCE_SIGN_SIZE[0] * .98,
      SOURCE_SIGN_CENTER[1] + (.5 - point.y / SOYVERSE_MARK_HEIGHT) * SOURCE_SIGN_SIZE[1] * .94,
      SOURCE_SIGN_Z
    ).applyMatrix4(local)
    outline.push(vertex.x, vertex.y, vertex.z)
  }
  for (const path of paths) {
    for (const contour of path.subPaths) {
      const points = contour.getPoints(6)
      for (let i = 1; i < points.length; i++) {
        append(points[i - 1])
        append(points[i])
      }
    }
  }
  const mark = new THREE.BufferGeometry()
  mark.setAttribute('position', new THREE.Float32BufferAttribute(outline, 3))
  return { mark, removed }
}
