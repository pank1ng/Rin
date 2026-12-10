import { describe, expect, test } from 'bun:test'
import { ROTARY_SWEEP, rotaryVolume } from '../src/components/basement/basement_vinyl_volume'

describe('Physical turntable volume knob', () => {
  test('clockwise raises and counterclockwise lowers volume over a 270 degree sweep', () => {
    expect(ROTARY_SWEEP * 180 / Math.PI).toBe(270)
    expect(rotaryVolume(.5, 0, Math.PI / 2)).toBeCloseTo(5 / 6)
    expect(rotaryVolume(.5, Math.PI / 2, 0)).toBeCloseTo(1 / 6)
  })

  test('crossing the angle seam preserves its direction and a small delta', () => {
    expect(rotaryVolume(.5, Math.PI - .08, -Math.PI + .08)).toBeCloseTo(.5 + .16 / ROTARY_SWEEP)
    expect(rotaryVolume(.5, -Math.PI + .08, Math.PI - .08)).toBeCloseTo(.5 - .16 / ROTARY_SWEEP)
  })

  test('the mechanical stops clamp the output without blocking reversal', () => {
    expect(rotaryVolume(.97, 0, .45)).toBe(1)
    expect(rotaryVolume(.03, .45, 0)).toBe(0)
    expect(rotaryVolume(1, .45, .40)).toBeLessThan(1)
    expect(rotaryVolume(0, .40, .45)).toBeGreaterThan(0)
  })
})

