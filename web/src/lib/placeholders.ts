import type { SiteConfig } from './types'
import { gIn, guestLang, type GuestKey, type Locale } from '../i18n/index.svelte'
import { infoForGuests, type InfoField } from './infoFields'

export function placeholder(field: InfoField, lang: Locale = guestLang()): string {
  return gIn(lang, `ph.${field}` as GuestKey)
}

export function withPlaceholders(c: SiteConfig, lang: Locale = guestLang()): SiteConfig {
  return infoForGuests(c, lang, (field) => placeholder(field, lang))
}
