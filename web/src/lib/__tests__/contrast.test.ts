import { describe, expect, it } from 'vitest'
import { contrast, contrastIssues } from '../contrast'

// person.svelte reads window at import: the default theme is copied here, and Appearance's own check uses the real one.
const DEFAULT_THEME = { ground: '#F3EEFF', ink: '#1B1033', pink: '#FF4F9A', sun: '#FFD23F', plum: '#5B2A86', lilac: '#E4D9FF' }

describe('contrast', () => {
  it('matches the WCAG reference values', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 5)
    expect(contrast('#FFFFFF', '#FFFFFF')).toBe(1)
    expect(contrast('#767676', '#FFFFFF')).toBeCloseTo(4.54, 2)
  })

  it('finds no issue in the default theme', () => {
    expect(contrastIssues(DEFAULT_THEME)).toEqual([])
  })

  it('names the pairs a light text color breaks', () => {
    const issues = contrastIssues({ ...DEFAULT_THEME, ink: '#BBBBBB' })
    expect(issues.map((i) => `${i.text}/${i.on}`)).toEqual(['ink/ground', 'ink/white', 'ink/lilac', 'ink/pink', 'ink/sun', 'white/ink'])
    expect(issues.every((i) => i.ratio < 4.5)).toBe(true)
  })
})
