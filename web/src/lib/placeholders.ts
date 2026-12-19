import type { SiteConfig } from './types'
import { gIn, guestLang, type Locale } from '../i18n/index.svelte'
import { infoForGuests, type InfoField } from './infoFields'

export function placeholder(field: InfoField, lang: Locale = guestLang()): string {
  // The map links are built from the address: they have no example, and are never shown as one.
  if (field === 'mapsUrl' || field === 'wazeUrl') return ''
  return gIn(lang, `ph.${field}`)
}

export function withPlaceholders(c: SiteConfig, lang: Locale = guestLang()): SiteConfig {
  return infoForGuests(c, lang, (field) => placeholder(field, lang))
}
