import type { Theme } from './types'

function channels(hex: string): number[] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
}

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG 2.2 contrast ratio between two #rrggbb colors, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** CSS color-mix(in srgb, a share%, b): a straight average of the encoded channels. */
function mix(a: string, b: string, share: number): string {
  const [ca, cb] = [channels(a), channels(b)]
  return '#' + ca.map((v, i) => Math.round(v * share + cb[i] * (1 - share)).toString(16).padStart(2, '0')).join('')
}

/**
 * The shades app.css derives from the theme (--ink-soft, --lilac-2…), with white and the fixed error red of `.error`.
 * The error red is checked on the ground only: on white it holds whatever the theme.
 */
export type Shade = keyof Theme | 'white' | 'error' | 'inkSoft' | 'inkFaint' | 'onNight' | 'night2' | 'lilac2' | 'lilac3' | 'pinkSoft' | 'sunSoft'

const WHITE = '#FFFFFF'

function shades(theme: Theme): Record<Shade, string> {
  const lilac2 = mix(theme.lilac, WHITE, 0.55)
  return {
    ...theme,
    white: WHITE,
    error: '#A0003F',
    inkSoft: mix(theme.ink, theme.ground, 0.78),
    // A suggested value shows as a placeholder in ink at 85% opacity on --lilac-2 (admin/Party.svelte).
    inkFaint: mix(theme.ink, lilac2, 0.85),
    onNight: mix(theme.lilac, theme.plum, 0.85),
    night2: mix(theme.ink, theme.plum, 0.85),
    lilac2,
    lilac3: mix(theme.lilac, theme.plum, 0.7),
    pinkSoft: mix(theme.pink, WHITE, 0.25),
    sunSoft: mix(theme.sun, WHITE, 0.3),
  }
}

/**
 * The pairs the stylesheets draw with the theme. Text is body size (WCAG 1.4.3, 4.5:1); a focus ring needs 3:1 against
 * what surrounds it (1.4.11): plum on light surfaces, the second accent on dark ones. A pair whose text pair is already
 * listed is left out of the focus pairs: 4.5:1 covers 3:1.
 */
const PAIRS: { use: 'text' | 'focus'; fg: Shade; on: Shade }[] = [
  { use: 'text', fg: 'ink', on: 'ground' },
  { use: 'text', fg: 'ink', on: 'white' },
  { use: 'text', fg: 'ink', on: 'lilac' },
  { use: 'text', fg: 'ink', on: 'lilac2' },
  { use: 'text', fg: 'ink', on: 'lilac3' },
  { use: 'text', fg: 'ink', on: 'pink' },
  { use: 'text', fg: 'ink', on: 'pinkSoft' },
  { use: 'text', fg: 'ink', on: 'sun' },
  { use: 'text', fg: 'ink', on: 'sunSoft' },
  { use: 'text', fg: 'inkFaint', on: 'lilac2' },
  { use: 'text', fg: 'white', on: 'ink' },
  { use: 'text', fg: 'white', on: 'night2' },
  { use: 'text', fg: 'plum', on: 'ground' },
  { use: 'text', fg: 'plum', on: 'white' },
  { use: 'text', fg: 'plum', on: 'lilac2' },
  { use: 'text', fg: 'inkSoft', on: 'ground' },
  { use: 'text', fg: 'inkSoft', on: 'white' },
  { use: 'text', fg: 'inkSoft', on: 'lilac2' },
  { use: 'text', fg: 'inkSoft', on: 'sunSoft' },
  { use: 'text', fg: 'onNight', on: 'ink' },
  { use: 'text', fg: 'sun', on: 'ink' },
  { use: 'text', fg: 'error', on: 'ground' },
  { use: 'focus', fg: 'plum', on: 'lilac' },
  { use: 'focus', fg: 'plum', on: 'pink' },
  { use: 'focus', fg: 'plum', on: 'sun' },
  { use: 'focus', fg: 'plum', on: 'sunSoft' },
  { use: 'focus', fg: 'sun', on: 'night2' },
]

export type ContrastIssue = { use: 'text' | 'focus'; fg: Shade; on: Shade; ratio: number; min: number }

export function contrastIssues(theme: Theme): ContrastIssue[] {
  if (!(Object.values(theme) as string[]).every((c) => /^#[0-9a-fA-F]{6}$/.test(c))) return []
  const color = shades(theme)
  return PAIRS.map((p) => ({ ...p, min: p.use === 'text' ? 4.5 : 3, ratio: contrast(color[p.fg], color[p.on]) })).filter((p) => p.ratio < p.min)
}
