import { MathUtils, Triangle, Vector3, type Mesh, type PerspectiveCamera } from 'three'

type Point = readonly [number, number]
export type ScreenQuad = readonly [Point, Point, Point, Point]

// The GLB screen has chamfered corners. Extrapolate its rectangular raster
// from the largest UV triangle, so the UI stays on the plane of the glass.
export function getCrtRaster(mesh: Mesh) {
  const geometry = mesh.geometry
  const uv = geometry.getAttribute('uv'), position = geometry.getAttribute('position'), index = geometry.getIndex()
  let largest = 0
  let plane: Triangle | undefined
  let vertices: Vector3[] = []
  for (let i = 0; i < (index?.count ?? position.count); i += 3) {
    const ids = [0, 1, 2].map(offset => index?.getX(i + offset) ?? i + offset)
    const sample = ids.map(id => new Vector3(uv.getX(id), uv.getY(id), 0))
    const triangle = new Triangle(sample[0], sample[1], sample[2])
    if (triangle.getArea() <= largest) continue
    largest = triangle.getArea()
    plane = triangle
    vertices = ids.map(id => new Vector3().fromBufferAttribute(position, id))
  }
  if (!plane) return null
  const w = new Vector3()
  return [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => {
    plane!.getBarycoord(new Vector3(x, y, 0), w)
    return new Vector3().addScaledVector(vertices[0], w.x).addScaledVector(vertices[1], w.y).addScaledVector(vertices[2], w.z)
  })
}

export function projectCrtRaster(mesh: Mesh, raster: Vector3[], camera: PerspectiveCamera, canvas: HTMLCanvasElement): ScreenQuad | null {
  const r = canvas.getBoundingClientRect()
  const sample = new Vector3()
  const points = raster.map(point => {
    sample.copy(point).applyMatrix4(mesh.matrixWorld).project(camera)
    return [r.left + (sample.x + 1) * r.width / 2, r.top + (1 - sample.y) * r.height / 2] as const
  })
  if (!points.every(point => point.every(Number.isFinite))) return null
  return [points[0], points[1], points[2], points[3]]
}

export function crtCssTransform(quad: ScreenQuad | null, width: number, height: number, roll: number) {
  if (!quad || roll >= 1 || width < 1 || height < 1) return 'none'
  // Round off the remaining CRT perspective as the picture reaches the edges
  // of the viewport. This is geometric movement only, not a dissolve.
  const settle = MathUtils.smoothstep(roll, .18, 1)
  const end = [[0, 0], [width, 0], [width, height], [0, height]]
  const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]] = quad.map(([x,y], i) =>
    [MathUtils.lerp(x, end[i][0], settle), MathUtils.lerp(y, end[i][1], settle)])
  const sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3
  const dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2
  const det = dx1 * dy2 - dx2 * dy1
  if (Math.abs(det) < 1e-5) return 'none'
  const g = (sx * dy2 - dx2 * sy) / det, h = (dx1 * sy - sx * dy1) / det
  return `matrix3d(${[(x1 - x0 + g*x1)/width, (y1-y0+g*y1)/width, 0, g/width,
    (x3-x0+h*x3)/height, (y3-y0+h*y3)/height, 0, h/height, 0, 0, 1, 0, x0, y0, 0, 1].join(',')})`
}
