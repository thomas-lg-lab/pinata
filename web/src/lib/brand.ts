import { site } from './site.svelte'
import { person } from './person'
import { bundle, guestLang } from '../i18n/index.svelte'

export function brandName(): string {
  const custom = site.record?.config.brand?.name?.trim()
  if (custom) return custom
  const p = person()
  return `${p.name || bundle(guestLang()).grammar.placeholders.name}${p.age}`
}

export function brandLogo(): string {
  const custom = site.record?.config.brand?.logo?.trim()
  if (custom) return custom
  const p = person()
  return `${(p.name || '?').charAt(0).toUpperCase()}${p.age}`
}
