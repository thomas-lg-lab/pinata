import { formOf } from './rsvpForm'
import type { ConfigTexts, SiteConfig, Tr } from './types'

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
  return owned.filter((key) => !sameValue(comparable(key, shown), comparable(key, fresh)))
}

/**
 * A form never saved reads as "the default": the first organizer to save writes that default out in full, which is
 * no change to it, and must not refuse the save of another organizer who had the tab open.
 */
function comparable(key: keyof SiteConfig, config: SiteConfig): unknown {
  return key === 'rsvp' && config.rsvp ? { ...config.rsvp, form: formOf(config) } : config[key]
}

/**
 * Every language counts, even one the tab never showed: typing a first translation in it makes the tab write all its
 * keys for that language, which would erase the ones another organizer just saved there.
 */
export function translationsChangedElsewhere(keys: (keyof ConfigTexts)[], shown: Tr<ConfigTexts> | undefined, fresh: Tr<ConfigTexts> | undefined): boolean {
  const langs = new Set([...Object.keys(shown ?? {}), ...Object.keys(fresh ?? {})]) as Set<keyof Tr<ConfigTexts>>
  return [...langs].some((lang) => keys.some((key) => !sameValue(shown?.[lang]?.[key], fresh?.[lang]?.[key])))
}

/** tr is merged field by field by several tabs, so no tab owns it: each names the translations it writes to saveConfig. */
export function ownedKeys(draft: Partial<SiteConfig>): (keyof SiteConfig)[] {
  return (Object.keys(draft) as (keyof SiteConfig)[]).filter((key) => key !== 'tr')
}
