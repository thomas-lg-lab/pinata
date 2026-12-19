import { site } from './site.svelte'
import { person } from './person'
import type { Person } from './types'
import { bundle, guestLang, type Locale, type TextKey } from '../i18n/index.svelte'
import { texts as frTexts } from '../i18n/fr/template'
import { PRONOUN_INDEX } from '../i18n/locales'
import { fillTemplate } from '../i18n/fill'
import { templateVars } from '../i18n/vars'

export const TEXT_KEYS = Object.keys(frTexts) as TextKey[]

export function fill(template: string, extra: Record<string, string | number> = {}, p: Person = person(), lang: Locale = guestLang()): string {
  const vars: Record<string, string> = {
    ...templateVars(p, lang),
    ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [k, String(v)])),
  }
  return fillTemplate(template, vars, PRONOUN_INDEX[p.pronoun] ?? 0, lang)
}

export function defaultText(key: TextKey, lang: Locale = guestLang()): string {
  return bundle(lang).template.texts[key]
}

export function customText(key: TextKey, lang: Locale = guestLang()): string {
  return site.record?.config.texts?.[lang]?.[key] ?? ''
}

export function t(key: TextKey, extra: Record<string, string | number> = {}): string {
  const custom = customText(key)
  return fill(custom.trim() ? custom : defaultText(key), extra)
}
