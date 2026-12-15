import type { SiteConfig } from './types'

/** Deep equality that ignores the order of object keys: two reads of the same config may list them differently. */
export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((item, i) => sameValue(item, b[i]))
  const ka = Object.keys(a).filter((k) => (a as Record<string, unknown>)[k] !== undefined)
  const kb = Object.keys(b).filter((k) => (b as Record<string, unknown>)[k] !== undefined)
  return ka.length === kb.length && ka.every((k) => sameValue((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
}

/** The owned keys someone else changed on the server since the tab showed them. */
export function changedElsewhere(owned: (keyof SiteConfig)[], shown: SiteConfig, fresh: SiteConfig): (keyof SiteConfig)[] {
  return owned.filter((key) => !sameValue(shown[key], fresh[key]))
}

/** tr is merged field by field by several tabs, so no tab owns it. */
export function ownedKeys(draft: Partial<SiteConfig>): (keyof SiteConfig)[] {
  return (Object.keys(draft) as (keyof SiteConfig)[]).filter((key) => key !== 'tr')
}
