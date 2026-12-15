import { describe, expect, it } from 'vitest'
import { frameStep } from '../frame'

describe('frameStep', () => {
  it('moves as far per second at 60, 120 and 30 Hz', () => {
    expect(frameStep(1000 + 1000 / 60, 1000)).toBeCloseTo(1)
    expect(frameStep(1000 + 1000 / 120, 1000)).toBeCloseTo(0.5)
    expect(frameStep(1000 + 1000 / 30, 1000)).toBeCloseTo(2)
  })

  it('counts one frame at the start and caps a long pause', () => {
    expect(frameStep(5000, 0)).toBe(1)
    expect(frameStep(5000, 1000)).toBe(4)
  })
})
