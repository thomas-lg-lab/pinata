import type { SiteConfig } from './types'
import { g, type GuestKey } from '../i18n/index.svelte'

export const PLACEHOLDER_FIELDS = [
  'dateLabel', 'startLabel', 'venueName', 'address', 'city', 'rsvpDeadline', 'signature',
] as const satisfies readonly (keyof SiteConfig)[]

/** Left empty, these are simply not shown to guests. */
export const OPTIONAL_FIELDS = ['endLabel', 'dressCode', 'dressCodeText'] as const satisfies readonly (keyof SiteConfig)[]

export type InfoField = (typeof PLACEHOLDER_FIELDS)[number] | (typeof OPTIONAL_FIELDS)[number]

export function placeholder(field: InfoField): string {
  return g(`ph.${field}` as GuestKey)
}

/** What guests see: an empty field shows a bracketed example in the party language until the organizers fill it in. */
export function withPlaceholders(c: SiteConfig): SiteConfig {
  const out = { ...c }
  for (const field of PLACEHOLDER_FIELDS) {
    if (!String(c[field] ?? '').trim()) out[field] = placeholder(field)
  }
  return out
}
