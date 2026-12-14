import type { SiteConfig } from './types'
import { g, siteLang, type GuestKey } from '../i18n/index.svelte'
import { infoForGuests, type InfoField } from './infoFields'

export function placeholder(field: InfoField): string {
  return g(`ph.${field}` as GuestKey)
}

export function withPlaceholders(c: SiteConfig): SiteConfig {
  return infoForGuests(c, siteLang(), placeholder)
}
