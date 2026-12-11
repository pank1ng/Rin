import * as THREE from 'three'

export function createVinylProjection() {
  const screen = new THREE.Vector3()
  return (button: HTMLElement | null, bounds: THREE.Box3, camera: THREE.PerspectiveCamera, width: number, height: number, minimum = 44) => {
    if (!button || button.hidden) return
    const hits = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
    for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) for (const z of [bounds.min.z, bounds.max.z]) {
      screen.set(x, y, z).project(camera)
      if (screen.z < -1 || screen.z > 1) continue
      const px = (.5 + screen.x * .5) * width
      const py = (.5 - screen.y * .5) * height
      hits.minX = Math.min(hits.minX, px)
      hits.maxX = Math.max(hits.maxX, px)
      hits.minY = Math.min(hits.minY, py)
      hits.maxY = Math.max(hits.maxY, py)
    }
    const x = (hits.minX + hits.maxX) * .5, y = (hits.minY + hits.maxY) * .5
    if (!(x >= 30 && x <= width - 30 && y >= 60 && y <= height - 55)) {
      delete button.dataset.projected
      return
    }
    button.dataset.projected = 'true'
    button.style.setProperty('--record-x', x + 'px')
    button.style.setProperty('--record-y', y + 'px')
    button.style.setProperty('--record-hit-w', Math.max(minimum, hits.maxX - hits.minX) + 'px')
    button.style.setProperty('--record-hit-h', Math.max(minimum, hits.maxY - hits.minY) + 'px')
  }
}

