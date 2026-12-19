import type { SiteConfig, Theme } from './types'

export const DEFAULT_THEME: Theme = { ground: '#F3EEFF', ink: '#1B1033', pink: '#FF4F9A', sun: '#FFD23F', plum: '#5B2A86', lilac: '#E4D9FF' }

export const THEME_KEYS: (keyof Theme)[] = ['ground', 'ink', 'pink', 'sun', 'plum', 'lilac']

export function themeOf(config: SiteConfig | null): Theme {
  return { ...DEFAULT_THEME, ...(config?.theme ?? {}) }
}
