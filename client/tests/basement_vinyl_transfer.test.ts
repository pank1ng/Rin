import { describe, expect, it } from 'bun:test'
import { VINYL_REDUCED_TRANSFER_MS, VINYL_TRANSFER_MS, vinylTransferPose } from '../src/components/basement/basement_vinyl_transfer'

describe('record transfer choreography', () => {
  it('keeps the installed disc seated before the old record lifts', () => {
    expect(vinylTransferPose(0).seated).toBe(true)
    expect(vinylTransferPose(.2).oldVisible).toBe(true)
    expect(vinylTransferPose(.2).newVisible).toBe(false)
  })
  it('hands off from the outgoing disc to sleeve-to-platter travel', () => {
    expect(vinylTransferPose(.39).oldVisible).toBe(true)
    expect(vinylTransferPose(.41).oldVisible).toBe(false)
    expect(vinylTransferPose(.41).newVisible).toBe(true)
    expect(vinylTransferPose(.99).seated).toBe(false)
    expect(vinylTransferPose(1).seated).toBe(true)
  })
  it('uses a deliberate transfer and a short reduced-motion path', () => {
    expect(VINYL_TRANSFER_MS).toBe(2400)
    expect(VINYL_REDUCED_TRANSFER_MS).toBeLessThan(200)
  })
  it('lifts straight out of the crate and aligns over the spindle before seating', () => {
    const lifting = vinylTransferPose(.51)
    expect(lifting.incoming).toBe(0)
    expect(lifting.newHeight).toBeGreaterThan(.1)
    const lowering = vinylTransferPose(.9)
    expect(lowering.incoming).toBe(1)
    expect(lowering.newHeight).toBeGreaterThan(0)
    expect(vinylTransferPose(1).newHeight).toBe(0)
  })
})
