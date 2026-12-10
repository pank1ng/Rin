import { MathUtils, Vector3 } from 'three'
import type { CourtCollider } from './basement_basketball_colliders'

// Office GLBs share this coordinate system. The top of SM_Red-VAT is y=3.232.
export const COURT = {
  spawn: new Vector3(5.197, 1.28, -9.75),
  hoop: new Vector3(5.197, 3.23, -14.069),
  rimRadius: .224,
  rimTube: .018,
  ballRadius: .151,
  backboardZ: -14.4,
  gravity: 9.81
}

const STEP = 1 / 240
const MIN_FLICK = .025

export type CourtContact = 'rim' | 'board' | 'floor' | 'building' | 'score'

// Screen distance is measured in viewport heights; speed is in heights/second.
export function flickVelocity(dx: number, lift: number, fingerSpeed: number) {
  const distance = Math.hypot(dx, lift)
  if (distance < MIN_FLICK) return null
  const power = MathUtils.clamp(.16 + distance * 1.9 + fingerSpeed * .16, .18, 1)
  const forward = lift / distance
  // A vertical upward flick sends the ball into the room; pulling down sends
  // it back toward the viewer. A horizontal release has no forward bias.
  return new Vector3(dx / distance * 4.6 * power,
    (forward > 0 ? .8 + forward * 6.35 : forward * 2.8 + .7) * power,
    -forward * 4.1 * power)
}

// One dynamic sphere is all the local game needs. Fixed substeps keep contact
// and downward hoop crossing independent of the renderer's frame rate.
export class BasementBasketballPhysics {
  readonly position = COURT.spawn.clone()
  readonly velocity = new Vector3()
  readonly spin = new Vector3()
  scored = false
  elapsed = 0
  private accumulator = 0
  private readonly rimNormal = new Vector3()
  private readonly previous = new Vector3()

  constructor(private readonly building?: CourtCollider) {}

  launch(origin: Vector3, velocity: Vector3) {
    this.position.copy(origin)
    this.velocity.copy(velocity)
    this.spin.set(velocity.z * .95, velocity.x * .5, -velocity.x * .95)
    this.scored = false
    this.elapsed = this.accumulator = 0
  }

  advance(delta: number, emit: (contact: CourtContact) => void) {
    this.accumulator += Math.min(.12, Math.max(0, delta))
    while (this.accumulator >= STEP) {
      this.accumulator -= STEP
      this.step(emit)
    }
  }

  private step(emit: (contact: CourtContact) => void) {
    const { position: p, velocity: v } = this
    const { hoop, rimRadius, rimTube, ballRadius, gravity, backboardZ } = COURT
    this.previous.copy(p)
    const oldX = p.x, oldY = p.y, oldZ = p.z
    this.elapsed += STEP
    p.y -= gravity * STEP * STEP * .5
    p.addScaledVector(v, STEP)
    v.y -= gravity * STEP

    // Closest point on the horizontal metal ring (swept tube).
    const x = p.x - hoop.x, z = p.z - hoop.z
    const radial = Math.hypot(x, z)
    if (radial > 1e-6) {
      const normal = this.rimNormal.set(x * (1 - rimRadius / radial), p.y - hoop.y, z * (1 - rimRadius / radial))
      const distance = normal.length()
      const limit = ballRadius + rimTube
      if (distance > 1e-6 && distance < limit) {
        normal.divideScalar(distance)
        p.addScaledVector(normal, limit - distance)
        const incoming = v.dot(normal)
        if (incoming < 0) {
          v.multiplyScalar(.96).addScaledVector(normal, -1.65 * incoming)
          this.spin.x += v.z * .45
          emit('rim')
        }
      }
    }

    // Front face of the physical board. Test the sphere against its extents.
    const boardFront = backboardZ + ballRadius
    const boardBack = backboardZ - ballRadius
    if (((v.z < 0 && oldZ >= boardFront && p.z < boardFront) ||
      (v.z > 0 && oldZ <= boardBack && p.z > boardBack)) &&
      Math.abs(p.x - hoop.x) < .58 + ballRadius && p.y > 3.17 - ballRadius && p.y < 4.08 + ballRadius) {
      p.z = v.z < 0 ? boardFront : boardBack
      v.z *= -.64
      v.multiplyScalar(.96)
      emit('board')
    }
    if (this.building?.resolve(p, this.previous, v, ballRadius)) emit('building')

    // No points on an upward crossing, a side hit, or if it grazes the metal opening.
    if (!this.scored && v.y < 0 && oldY > hoop.y && p.y <= hoop.y) {
      const t = (oldY - hoop.y) / (oldY - p.y)
      const passed = Math.hypot(MathUtils.lerp(oldX, p.x, t) - hoop.x, MathUtils.lerp(oldZ, p.z, t) - hoop.z)
      if (passed <= rimRadius - rimTube - ballRadius + .001) {
        this.scored = true
        emit('score')
      }
    }

    if (p.y < ballRadius) {
      p.y = ballRadius
      if (v.y < -1) {
        v.y *= -.61
        emit('floor')
      } else v.y = 0
      v.x *= .97
      v.z *= .97
    }
  }
}
