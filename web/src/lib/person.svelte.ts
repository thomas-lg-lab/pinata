import { site } from './site.svelte'
import type { Era, EraDef, Person, Pronoun, SiteConfig, Theme } from './types'

import { a, bundle, guestLang, uiLang, LOCALE_IDS, type Locale, type TextKey } from '../i18n/index.svelte'
import { localizeEra } from './translate'
import { PRONOUN_INDEX } from '../i18n/locales'
import { DEFAULT_THEME } from './theme'

export type { TextKey }

export const TEXT_KEYS = Object.keys(bundle('fr').template.texts) as TextKey[]

export function pronouns(lang: Locale = uiLang()): { id: Pronoun; label: string }[] {
  const labels = bundle(lang).grammar.pronouns
  return (Object.keys(labels) as Pronoun[]).map((id) => ({ id, label: labels[id] }))
}

export const DEFAULT_PERSON: Person = { name: '', pronoun: 'she', birthYear: null, age: 30 }

export { DEFAULT_THEME }

export const THEME_KEYS: (keyof Theme)[] = ['ground', 'ink', 'pink', 'sun', 'plum', 'lilac']

export function themeFields(): { key: keyof Theme; label: string }[] {
  return THEME_KEYS.map((key) => ({ key, label: a(`theme.${key}`) }))
}

export const ERA_DEFAULTS: { id: Era; from: number; to: number | null }[] = [
  { id: 'early', from: 0, to: 6 },
  { id: 'childhood', from: 7, to: 14 },
  { id: 'teen', from: 15, to: 21 },
  { id: 'adult', from: 22, to: null },
  { id: 'party', from: -1, to: null },
]

export function person(config: SiteConfig | null = site.record?.config ?? null): Person {
  return { ...DEFAULT_PERSON, ...(config?.person ?? {}) }
}

/** The celebrated person's name, or the bracketed placeholder while it is not set. */
export function displayName(): string {
  return person().name || bundle(guestLang()).grammar.placeholders.name
}

/**
 * The variables of every language are known, the asked language's winning: an organizer's text with no translation is
 * shown in its own language, with its own variables ({prenom}, {de}), to guests who read another one.
 */
export function fill(template: string, extra: Record<string, string | number> = {}, p: Person = person(), lang: Locale = guestLang()): string {
  const varsIn = (l: Locale) => {
    const grammar = bundle(l).grammar
    const ph = grammar.placeholders
    return grammar.vars({
      name: p.name || ph.name,
      age: p.age,
      birth: p.birthYear ? String(p.birthYear) : ph.birth,
      year: p.birthYear ? String(p.birthYear + p.age) : ph.year,
      pronoun: p.pronoun,
    })
  }
  const vars: Record<string, string> = {
    ...Object.fromEntries(LOCALE_IDS.filter((l) => l !== lang).flatMap((l) => Object.entries(varsIn(l)))),
    ...varsIn(lang),
    ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [k, String(v)])),
  }
  const index = PRONOUN_INDEX[p.pronoun] ?? 0
  return template.replace(/\{([^{}]*)\}/g, (match, inner: string) => {
    if (inner.includes('|')) return inner.split('|')[index] ?? ''
    return Object.hasOwn(vars, inner) ? vars[inner] : match
  })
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

export const BUILTIN_ERA_IDS = ERA_DEFAULTS.map((e) => e.id)

/** The era every gallery hides while it has no photo, so the guest page is not padded before the party. */
export const PARTY_ERA = 'party'

function autoEra(id: string, config: SiteConfig | null, lang: Locale): { title: string; years: string } | null {
  const def = ERA_DEFAULTS.find((e) => e.id === id)
  if (!def) return null
  const p = person(config)
  const party = p.birthYear ? p.birthYear + p.age : null
  let years = bundle(lang).grammar.placeholders.years
  if (p.birthYear && party) {
    years = def.from < 0 ? String(party) : `${p.birthYear + def.from}–${def.to === null ? party : p.birthYear + def.to}`
  }
  return { title: (bundle(lang).template.eras as Record<string, string>)[def.id], years }
}

export function eraDefs(config: SiteConfig | null = site.record?.config ?? null): EraDef[] {
  return config?.eras ?? ERA_DEFAULTS.map((e) => ({ id: e.id, title: '', years: '' }))
}

/** Era titles in `lang`: the guest's language on the guest site, the default one in the backstage. */
export function eras(config: SiteConfig | null = site.record?.config ?? null, lang: Locale = guestLang()): { id: string; title: string; years: string }[] {
  return eraDefs(config).map((raw) => {
    const def = localizeEra(raw, lang)
    const auto = autoEra(def.id, config, lang)
    return { id: def.id, title: def.title.trim() || auto?.title || '', years: def.years.trim() || auto?.years || '' }
  })
}

/** The era whose years contain the photo's year; the narrowest one wins, so a one-year era beats the decade around it. */
export function eraForYear(year: string, config: SiteConfig | null = site.record?.config ?? null): string {
  const target = Number(year.match(/\d{4}/)?.[0])
  if (!target) return ''
  let best = ''
  let bestSpan = Infinity
  for (const era of eras(config)) {
    const bounds = (era.years.match(/\d{4}/g) ?? []).map(Number)
    if (!bounds.length) continue
    const from = Math.min(...bounds)
    const to = Math.max(...bounds)
    if (target >= from && target <= to && to - from < bestSpan) {
      best = era.id
      bestSpan = to - from
    }
  }
  return best
}

export function autoEraOf(id: string, config: SiteConfig | null = site.record?.config ?? null, lang: Locale = config?.lang ?? guestLang()): { title: string; years: string } | null {
  return autoEra(id, config, lang)
}

export function themeOf(config: SiteConfig | null = site.record?.config ?? null): Theme {
  return { ...DEFAULT_THEME, ...(config?.theme ?? {}) }
}

/** The title is left alone unless given: on the site, App names the tab after the page shown. */
export function applyTheme(theme: Theme, logo: string = brandLogo(), title?: string): void {
  const root = document.documentElement.style
  for (const key of THEME_KEYS) {
    if (/^#[0-9a-fA-F]{6}$/.test(theme[key])) root.setProperty(`--${key}`, theme[key])
  }
  logo = logo.replace(/[<>&"]/g, '')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="29" fill="${theme.pink}" stroke="${theme.ink}" stroke-width="4"/><text x="32" y="41" text-anchor="middle" font-family="Arial, sans-serif" font-weight="900" font-size="${logo.length > 3 ? 18 : 24}" fill="${theme.ink}">${logo}</text></svg>`
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  if (icon) icon.href = `data:image/svg+xml,${encodeURIComponent(svg)}`
  if (title !== undefined) document.title = title
  document.documentElement.lang = guestLang()
}
