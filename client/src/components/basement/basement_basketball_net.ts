import { BufferAttribute, BufferGeometry, Color, LineBasicMaterial, LineSegments, Vector3 } from 'three'
import { COURT } from './basement_basketball_physics'

const COLUMNS = 16
const ROWS = 7
const STEP = 1 / 120

export function createBasketballNet() {
  const nodes = Array.from({ length: ROWS * COLUMNS }, (_, i) => {
    const row = Math.floor(i / COLUMNS), col = i % COLUMNS
    const height = row / (ROWS - 1)
    const radius = .221 - height * .104
    const angle = (col + (row % 2) * .5) * 2 * Math.PI / COLUMNS
    const rest = COURT.hoop.clone().add(new Vector3(Math.cos(angle) * radius, -.017 - height * .365, Math.sin(angle) * radius))
    return { rest, p: rest.clone(), old: rest.clone(), fixed: !row }
  })
  const links: { a: number; b: number; length: number; visible: boolean }[] = []
  const connect = (a: number, b: number, visible: boolean) => links.push({ a, b, length: nodes[a].rest.distanceTo(nodes[b].rest), visible })
  for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLUMNS; col++) {
    const i = row * COLUMNS + col
    connect(i, row * COLUMNS + (col + 1) % COLUMNS, row === ROWS - 1)
    if (row) {
      connect(i, (row - 1) * COLUMNS + col, true)
      connect(i, (row - 1) * COLUMNS + (col + (row % 2 ? 1 : COLUMNS - 1)) % COLUMNS, true)
    }
  }
  const visible = links.filter(link => link.visible)
  const points = new Float32Array(visible.length * 6)
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(points, 3))
  const material = new LineBasicMaterial({ color: new Color(0xbdb2a3), transparent: true, opacity: .8 })
  const mesh = new LineSegments(geometry, material)
  mesh.name = 'SOYVERSE_SPRING_NET'
  mesh.frustumCulled = false
  const force = new Vector3(), delta = new Vector3()
  let remainder = 0
  let awake = 0
  const write = () => {
    visible.forEach(({ a, b }, i) => {
      nodes[a].p.toArray(points, i * 6)
      nodes[b].p.toArray(points, i * 6 + 3)
    })
    geometry.attributes.position.needsUpdate = true
  }
  write()

  return {
    mesh,
    update(dt: number, ball?: Vector3, ballVelocity?: Vector3) {
      const near = Boolean(ball && Math.abs(ball.y - COURT.hoop.y + .16) < .58 &&
        Math.hypot(ball.x - COURT.hoop.x, ball.z - COURT.hoop.z) < .46)
      if (near) awake = 1.55
      else awake -= dt
      if (awake <= 0) return
      remainder += dt
      const radius = COURT.ballRadius + .007
      while (remainder >= STEP) {
        remainder -= STEP
        for (const n of nodes) {
          if (n.fixed) continue
          force.subVectors(n.p, n.old).multiplyScalar(.956)
            .addScaledVector(delta.subVectors(n.rest, n.p), .036)
          n.old.copy(n.p)
          n.p.add(force)
        }
        for (let iteration = 0; iteration < 4; iteration++) {
          for (const link of links) {
            const a = nodes[link.a], b = nodes[link.b]
            delta.subVectors(b.p, a.p)
            const length = delta.length()
            if (length < 1e-7 || length <= link.length) continue
            delta.multiplyScalar((length - link.length) / length * (a.fixed || b.fixed ? .78 : .43))
            if (!a.fixed) a.p.add(delta)
            if (!b.fixed) b.p.sub(delta)
          }
          if (!near || !ball) continue
          for (const n of nodes) {
            if (n.fixed) continue
            delta.subVectors(n.p, ball)
            const distance = delta.length()
            if (distance < radius && distance > 1e-5) {
              n.p.addScaledVector(delta, (radius - distance) / distance)
              if (iteration === 0 && ballVelocity) {
                n.p.addScaledVector(ballVelocity, STEP * .32)
                ballVelocity.multiplyScalar(.99975)
              }
            }
          }
        }
      }
      write()
    },
    dispose() { mesh.removeFromParent(); geometry.dispose(); material.dispose() }
  }
}
