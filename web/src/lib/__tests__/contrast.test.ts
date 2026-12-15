import { describe, expect, it } from 'vitest'
import { contrast, contrastIssues } from '../contrast'
import { DEFAULT_THEME } from '../theme'

describe('contrast', () => {
  it('matches the WCAG reference values', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 5)
    expect(contrast('#FFFFFF', '#FFFFFF')).toBe(1)
    expect(contrast('#767676', '#FFFFFF')).toBeCloseTo(4.54, 2)
  })

  it('finds no issue in the default theme', () => {
    expect(contrastIssues(DEFAULT_THEME)).toEqual([])
  })

  it('names the text pairs a light text color breaks', () => {
    const issues = contrastIssues({ ...DEFAULT_THEME, ink: '#BBBBBB' })
    expect(issues.filter((i) => i.use === 'text').map((i) => `${i.fg}/${i.on}`)).toEqual(['ink/ground', 'ink/white', 'ink/lilac', 'ink/pink', 'ink/sun', 'white/ink', 'white/night2', 'inkSoft/ground', 'inkSoft/white', 'onNight/ink'])
    expect(issues.every((i) => i.ratio < i.min)).toBe(true)
  })

  it('flags a second accent too dark for the focus ring on dark surfaces, at 3:1', () => {
    const issues = contrastIssues({ ...DEFAULT_THEME, sun: '#3A2A55' })
    expect(issues.map((i) => `${i.use}:${i.fg}/${i.on}:${i.min}`)).toContain('focus:sun/ink:3')
  })
})
