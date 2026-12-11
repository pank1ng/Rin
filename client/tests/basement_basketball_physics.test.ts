import { describe, expect, test } from 'bun:test'
import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three'
import { BasementBasketballPhysics, COURT, flickVelocity, type CourtContact } from '../src/components/basement/basement_basketball_physics'
import { buildCourtCollider } from '../src/components/basement/basement_basketball_colliders'
import { createBasketballNet } from '../src/components/basement/basement_basketball_net'

function simulate(origin: Vector3, velocity: Vector3, framesPerSecond = 60, seconds = 2) {
  const ball = new BasementBasketballPhysics()
  const contacts: CourtContact[] = []
  ball.launch(origin, velocity)
  for (let frame = 0; frame < framesPerSecond * seconds; frame++) {
    ball.advance(1 / framesPerSecond, contact => contacts.push(contact))
  }
  return { ball, contacts }
}

describe('Basement basketball', () => {
  test('small gestures cancel; power follows input and four directions remain distinct', () => {
    expect(flickVelocity(0, 0, 0)).toBeNull()
    expect(flickVelocity(.1, 0, 1)!.x).toBeGreaterThan(0)
    expect(flickVelocity(-.1, 0, 1)!.x).toBeLessThan(0)
    expect(flickVelocity(0, -.1, 1)!.z).toBeGreaterThan(0)
    expect(flickVelocity(0, .1, 1)!.z).toBeLessThan(0)
    expect(flickVelocity(0, .15, 1.5)!.y).toBeGreaterThan(flickVelocity(0, .15, .5)!.y)
    expect(flickVelocity(0, .4, 10)!.y).toBeLessThan(7.2)
  })

  test('downward entry through the center scores once at different frame rates', () => {
    const start = COURT.hoop.clone().add(new Vector3(0, .42, 0))
    for (const hz of [30, 60, 120]) {
      const { contacts } = simulate(start, new Vector3(0, -1, 0), hz)
      expect(contacts.filter(c => c === 'score')).toHaveLength(1)
      expect(contacts).not.toContain('rim')
    }
  })

  test('an upward crossing on its own is not a basket', () => {
    const start = COURT.hoop.clone().add(new Vector3(0, -.35, 0))
    const { ball, contacts } = simulate(start, new Vector3(0, 5, 0), 60, .25)
    expect(ball.position.y).toBeGreaterThan(COURT.hoop.y)
    expect(contacts).not.toContain('score')
  })

  test('steel rim, backboard and floor physically reflect the ball', () => {
    const fromRim = COURT.hoop.clone().add(new Vector3(COURT.rimRadius, .37, 0))
    const rim = simulate(fromRim, new Vector3(0, -3, 0), 60, .1)
    expect(rim.contacts).toContain('rim')
    expect(rim.ball.velocity.y).toBeGreaterThan(0)
    expect(rim.contacts).not.toContain('score')

    const board = simulate(new Vector3(COURT.hoop.x, 3.8, -14), new Vector3(0, 0, -6), 60, .16)
    expect(board.contacts).toContain('board')
    expect(board.ball.velocity.z).toBeGreaterThan(0)

    const floor = simulate(new Vector3(5, .4, -10), new Vector3(0, -3, 0), 60, .11)
    expect(floor.contacts).toContain('floor')
    expect(floor.ball.velocity.y).toBeGreaterThan(0)
  })

  test('thin transformed architectural surfaces bounce the ball from both faces', () => {
    const room = new Group()
    room.scale.setScalar(.7)
    room.position.set(-2, 1, 4)
    const wall = new Mesh(new PlaneGeometry(3, 3), new MeshBasicMaterial())
    wall.position.set(5, 2, -8)
    wall.rotation.y = Math.PI / 2
    room.add(wall)
    const collider = buildCourtCollider(room, [wall])
    expect(collider.triangles).toBe(2)
    for (const side of [1, -1]) {
      const flight = new BasementBasketballPhysics(collider)
      const contacts: CourtContact[] = []
      flight.launch(new Vector3(5 + side * .28, 2, -8), new Vector3(-side * 3, 0, 0))
      flight.advance(.1, event => contacts.push(event))
      expect(contacts).toContain('building')
      expect(flight.velocity.x * side).toBeGreaterThan(0)
    }
  })

  test('a ball passing through stretches the net below its fixed rim', () => {
    const net = createBasketballNet()
    const initial = (net.mesh.geometry.attributes.position.array as Float32Array).slice()
    const ball = COURT.hoop.clone(), velocity = new Vector3(0, -3, 0)
    for (let i = 0; i < 15; i++) {
      ball.y -= .027
      net.update(1 / 120, ball, velocity)
    }
    const current = net.mesh.geometry.attributes.position.array
    expect(initial.reduce((max, value, index) => Math.max(max, Math.abs(value - current[index])), 0)).toBeGreaterThan(.02)
    expect(velocity.y).toBeGreaterThan(-3)
    net.dispose()
  })
})
