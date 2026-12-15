import type { Theme } from './types'

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG 2.2 contrast ratio between two #rrggbb colors, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const WHITE = '#FFFFFF'

/** The text-on-background pairs the stylesheets use with the theme colors; all are body-size text (WCAG 1.4.3, 4.5:1). */
const PAIRS: { text: keyof Theme | 'white'; on: keyof Theme | 'white' }[] = [
  { text: 'ink', on: 'ground' },
  { text: 'ink', on: 'white' },
  { text: 'ink', on: 'lilac' },
  { text: 'ink', on: 'pink' },
  { text: 'ink', on: 'sun' },
  { text: 'white', on: 'ink' },
  { text: 'plum', on: 'ground' },
  { text: 'plum', on: 'white' },
]

export type ContrastIssue = { text: keyof Theme | 'white'; on: keyof Theme | 'white'; ratio: number }

export function contrastIssues(theme: Theme, min = 4.5): ContrastIssue[] {
  const color = (key: keyof Theme | 'white') => (key === 'white' ? WHITE : theme[key])
  return PAIRS.filter((p) => /^#[0-9a-fA-F]{6}$/.test(color(p.text)) && /^#[0-9a-fA-F]{6}$/.test(color(p.on)))
    .map((p) => ({ ...p, ratio: contrast(color(p.text), color(p.on)) }))
    .filter((p) => p.ratio < min)
}
