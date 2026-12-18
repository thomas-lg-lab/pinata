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
    expect(issues.filter((i) => i.use === 'text').map((i) => `${i.fg}/${i.on}`)).toEqual([
      'ink/ground', 'ink/white', 'ink/lilac', 'ink/lilac2', 'ink/lilac3', 'ink/pink', 'ink/pinkSoft', 'ink/sun', 'ink/sunSoft',
      'inkFaint/lilac2', 'white/ink', 'white/night2', 'inkSoft/ground', 'inkSoft/white', 'inkSoft/lilac2', 'inkSoft/sunSoft', 'onNight/ink', 'sun/ink',
    ])
    expect(issues.every((i) => i.ratio < i.min)).toBe(true)
  })

  it.each([
    ['text:ink/lilac2:4.5', { ink: '#8C8C8C' }],
    ['text:ink/lilac3:4.5', { lilac: '#7A6A9A' }],
    ['text:ink/pinkSoft:4.5', { ink: '#8C8C8C' }],
    ['text:ink/sunSoft:4.5', { ink: '#8C8C8C' }],
    ['text:inkFaint/lilac2:4.5', { ink: '#6A6A6A' }],
    ['text:plum/lilac2:4.5', { plum: '#9A7AB8' }],
    ['text:inkSoft/lilac2:4.5', { ink: '#5A5A5A', ground: '#FFFFFF' }],
    ['text:inkSoft/sunSoft:4.5', { ink: '#5A5A5A', ground: '#FFFFFF' }],
    ['text:sun/ink:4.5', { sun: '#3A2A55' }],
    ['text:error/ground:4.5', { ground: '#7A2050' }],
    ['focus:plum/pink:3', { pink: '#8A3A9A' }],
    ['focus:plum/sun:3', { sun: '#8A5AAA' }],
    ['focus:plum/sunSoft:3', { plum: '#C8B8D8' }],
    ['focus:sun/night2:3', { sun: '#3A2A55' }],
  ])('reports %s for a theme that breaks it', (pair, colors) => {
    const issues = contrastIssues({ ...DEFAULT_THEME, ...colors })
    expect(issues.map((i) => `${i.use}:${i.fg}/${i.on}:${i.min}`)).toContain(pair)
  })
})
