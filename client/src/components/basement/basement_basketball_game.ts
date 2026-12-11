import * as THREE from 'three'
import { BasementBasketballPhysics, COURT, flickVelocity, type CourtContact } from './basement_basketball_physics'
import { buildCourtCollider } from './basement_basketball_colliders'
import type { createBasketballNet } from './basement_basketball_net'

export type BasketballHudState = {
  score: number
  highScore: number
  shots: number
  timeLeft: number
  status: 'ready' | 'playing' | 'scored' | 'missed' | 'finished'
}

export type BasketballPointerControls = {
  begin: (id: number, x: number, y: number) => boolean
  move: (id: number, x: number, y: number) => void
  end: (id: number, x: number, y: number) => void
  cancel: (id: number) => void
}

const HIGH_SCORE = 'soyverse-basketball-high-score'
const ROUND_SECONDS = 24
export const BASKET_POINTS = 10

export function readBasketballHighScore() {
  try { return Math.max(0, Number(localStorage.getItem(HIGH_SCORE)) || 0) }
  catch { return 0 }
}

export function createBasketballGame(
  model: THREE.Group, ball: THREE.Group, camera: THREE.Camera, container: HTMLDivElement,
  publish: (hud: BasketballHudState) => void,
  playSound: (sound: 'swoosh' | 'net' | 'thump' | 'buzzer') => void,
  surfaces: readonly THREE.Mesh[], net: ReturnType<typeof createBasketballNet>
) {
  let flight: BasementBasketballPhysics | undefined
  const raycaster = new THREE.Raycaster()
  const pointer = new THREE.Vector2()
  const hitSphere = new THREE.Sphere()
  const point = new THREE.Vector3()
  const normal = new THREE.Vector3()
  const dragPlane = new THREE.Plane()
  const grabOffset = new THREE.Vector3()
  const samples: Array<{ x: number; y: number; time: number }> = []
  let id: number | null = null
  let startX = 0, startY = 0
  let state: 'idle' | 'held' | 'flight' | 'finished' = 'idle'
  let deadline = 0
  let lastImpact = -1
  let active = false
  const hud: BasketballHudState = {
    score: 0, highScore: readBasketballHighScore(), shots: 0, timeLeft: ROUND_SECONDS, status: 'ready'
  }
  const send = () => publish({ ...hud })
  const setState = (next: typeof state) => {
    state = next
    container.dataset.basketballState = next
    container.dataset.basketballBallHover = 'false'
  }
  const returnBall = () => {
    id = null
    ball.position.copy(COURT.spawn)
    ball.rotation.set(0, 0, 0)
    ball.visible = active
    setState('idle')
  }
  const reset = () => {
    deadline = 0
    Object.assign(hud, { score: 0, shots: 0, timeLeft: ROUND_SECONDS, status: 'ready' })
    returnBall()
    send()
  }
  const setRay = (x: number, y: number) => {
    const rect = container.getBoundingClientRect()
    pointer.set((x - rect.left) * 2 / rect.width - 1, 1 - (y - rect.top) * 2 / rect.height)
    raycaster.setFromCamera(pointer, camera)
    return rect.height
  }
  const hitBall = () => {
    model.localToWorld(hitSphere.center.copy(ball.position))
    hitSphere.radius = COURT.ballRadius * model.scale.x * 1.12
    return raycaster.ray.intersectsSphere(hitSphere)
  }
  const sample = (x: number, y: number, time: number) => {
    samples.push({ x, y, time })
    while (samples.length > 1 && time - samples[0].time > 140) samples.shift()
  }
  const moveBall = (x: number, y: number) => {
    const height = setRay(x, y)
    if (raycaster.ray.intersectPlane(dragPlane, point)) {
      model.worldToLocal(point).add(grabOffset)
      ball.position.set(THREE.MathUtils.clamp(point.x, COURT.spawn.x - .85, COURT.spawn.x + .85),
        THREE.MathUtils.clamp(point.y, .55, 2.42), COURT.spawn.z)
    }
    sample(x, y, performance.now())
    return height
  }
  const contact = (kind: CourtContact) => {
    if (kind === 'score') {
      hud.score += BASKET_POINTS
      hud.status = 'scored'
      if (hud.score > hud.highScore) {
        hud.highScore = hud.score
        try { localStorage.setItem(HIGH_SCORE, String(hud.highScore)) } catch { /* session only */ }
      }
      send()
      playSound('net')
    } else if (flight && flight.elapsed - lastImpact > .11) {
      lastImpact = flight.elapsed
      playSound('thump')
    }
  }

  const controls: BasketballPointerControls = {
    begin(pointerId, x, y) {
      if (!active || state !== 'idle' || !ball.visible) return false
      setRay(x, y)
      if (!hitBall()) return false
      normal.set(0, 0, 1).transformDirection(model.matrixWorld)
      dragPlane.setFromNormalAndCoplanarPoint(normal, hitSphere.center)
      if (!raycaster.ray.intersectPlane(dragPlane, point)) return false
      grabOffset.copy(ball.position).sub(model.worldToLocal(point))
      id = pointerId
      startX = x
      startY = y
      samples.length = 0
      sample(x, y, performance.now())
      setState('held')
      return true
    },
    move(pointerId, x, y) {
      if (!active) return
      if (state === 'held' && id === pointerId) moveBall(x, y)
      else if (state === 'idle' && ball.visible) {
        setRay(x, y)
        container.dataset.basketballBallHover = String(hitBall())
      }
    },
    end(pointerId, x, y) {
      if (state !== 'held' || id !== pointerId) return
      const now = performance.now()
      const height = moveBall(x, y)
      const first = samples[0]
      const recentX = (x - first.x) / height, recentY = (first.y - y) / height
      const speed = Math.hypot(recentX, recentY) / Math.max(.04, (now - first.time) / 1000)
      const totalX = (x - startX) / height, totalY = (startY - y) / height
      const useRecent = Math.hypot(recentX, recentY) > .035
      const velocity = flickVelocity(useRecent ? recentX : totalX, useRecent ? recentY : totalY, speed)
      if (!velocity) { returnBall(); return }
      if (!flight) { returnBall(); return }
      id = null
      if (!deadline) deadline = now + ROUND_SECONDS * 1000
      flight.launch(ball.position, velocity)
      lastImpact = -1
      setState('flight')
      hud.shots += 1
      hud.status = 'playing'
      send()
      playSound('swoosh')
    },
    cancel(pointerId) {
      if (id === pointerId && state === 'held') returnBall()
    }
  }

  return {
    controls, reset,
    update(nextActive: boolean, delta: number, now: number) {
      if (active !== nextActive) {
        active = nextActive
        if (active && !flight) {
          const collider = buildCourtCollider(model, surfaces)
          flight = new BasementBasketballPhysics(collider)
          container.dataset.courtTriangles = String(collider.triangles)
        }
        reset()
      }
      if (!active || state === 'finished') return
      if (deadline) {
        const timeLeft = Math.max(0, Math.ceil((deadline - now) / 1000))
        if (timeLeft === 0) {
          id = null
          hud.timeLeft = 0
          hud.status = 'finished'
          setState('finished')
          ball.visible = false
          send()
          playSound('buzzer')
          return
        }
        if (timeLeft !== hud.timeLeft) { hud.timeLeft = timeLeft; send() }
      }
      if (state !== 'flight' || !flight) { net.update(delta); return }
      // Feed cloth contacts at small intervals, including on low-FPS devices,
      // so a fast ball cannot skip straight from above to below the net.
      for (let rest = delta; rest > 1e-6;) {
        const step = Math.min(rest, 1 / 120)
        flight.advance(step, contact)
        net.update(step, flight.position, flight.velocity)
        rest -= step
      }
      ball.position.copy(flight.position)
      ball.rotation.x += flight.spin.x * delta
      ball.rotation.y += flight.spin.y * delta
      ball.rotation.z += flight.spin.z * delta
      if (flight.elapsed > 4.4 || flight.position.y < -1 ||
        (flight.position.y < .23 && flight.velocity.lengthSq() < .5 && flight.elapsed > 1.25)) {
        if (!flight.scored) { hud.status = 'missed'; send() }
        returnBall()
      }
    }
  }
}
