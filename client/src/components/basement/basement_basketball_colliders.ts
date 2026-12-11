import { Matrix4, Mesh, Sphere, Triangle, Vector3, type Object3D } from 'three'
import { Octree } from 'three/examples/jsm/math/Octree.js'

export type CourtCollider = {
  resolve: (position: Vector3, previous: Vector3, velocity: Vector3, radius: number) => boolean
  triangles: number
}

// Only the authored static office and its props are submitted by the scene.
// Helpers/decals have no mass. The ball/rim/backboard use dedicated colliders.
export function collectCourtSurfaces(group: Object3D) {
  const meshes: Mesh[] = []
  group.traverseVisible(object => {
    if (object instanceof Mesh && !/Basketball(Hoop|Glass)|^(SM_Glass_Dust|SOYVERSE_|SM_Rain|GR_)/i.test(object.name)) {
      meshes.push(object)
    }
  })
  return meshes
}

export function buildCourtCollider(root: Object3D, meshes: readonly Mesh[]): CourtCollider {
  root.updateMatrixWorld(true)
  const tree = new Octree()
  tree.maxLevel = 9
  tree.trianglesPerLeaf = 28
  const worldToCourt = root.matrixWorld.clone().invert()
  const matrix = new Matrix4()
  let count = 0
  for (const mesh of meshes) {
    const geometry = mesh.geometry
    const positions = geometry.getAttribute('position')
    if (!positions) continue
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    matrix.multiplyMatrices(worldToCourt, mesh.matrixWorld)
    if (geometry.boundingBox?.isEmpty()) continue
    const index = geometry.getIndex()
    for (let i = 0, end = (index ?? positions).count - 2; i < end; i += 3) {
      const vertex = (j: number) => new Vector3().fromBufferAttribute(positions, index ? index.getX(j) : j).applyMatrix4(matrix)
      const triangle = new Triangle(vertex(i), vertex(i + 1), vertex(i + 2))
      if (triangle.getArea() < 1e-8) continue
      tree.addTriangle(triangle)
      count++
    }
  }
  if (count) tree.build()
  const sphere = new Sphere()
  const candidates: Triangle[] = []
  const nearest = new Vector3(), normal = new Vector3(), best = new Vector3(), oldNormal = new Vector3()
  return {
    triangles: count,
    resolve(position, previous, velocity, radius) {
      if (!count) return false
      let bounced = false
      for (let pass = 0; pass < 3; pass++) {
        sphere.center.copy(position)
        sphere.radius = radius
        candidates.length = 0
        tree.getSphereTriangles(sphere, candidates)
        let depth = 0
        for (const triangle of candidates) {
          triangle.closestPointToPoint(position, nearest)
          normal.subVectors(position, nearest)
          const distance = normal.length()
          if (radius - distance <= depth) continue
          // Treat glass and any one-sided triangle as solid from either face.
          if (distance > 1e-6) normal.divideScalar(distance)
          else {
            triangle.getNormal(normal)
            if (oldNormal.subVectors(previous, triangle.a).dot(normal) < 0) normal.negate()
          }
          depth = radius - distance
          best.copy(normal)
        }
        if (depth <= 0) break
        position.addScaledVector(best, depth + .0002)
        const into = velocity.dot(best)
        if (into >= 0) continue
        const restitution = best.y > .65 ? .51 : .48
        velocity.multiplyScalar(best.y > .65 ? .88 : .94).addScaledVector(best, -(into * (1 + restitution)))
        bounced ||= into < -.7
      }
      return bounced
    }
  }
}
