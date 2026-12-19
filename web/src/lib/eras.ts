import { site } from './site.svelte'
import { person } from './person'
import { localizeEra } from './translate'
import type { Era, EraDef, SiteConfig } from './types'
import { bundle, guestLang, type Locale } from '../i18n/index.svelte'

const ERA_DEFAULTS: { id: Era; from: number; to: number | null }[] = [
  { id: 'early', from: 0, to: 6 },
  { id: 'childhood', from: 7, to: 14 },
  { id: 'teen', from: 15, to: 21 },
  { id: 'adult', from: 22, to: null },
  { id: 'party', from: -1, to: null },
]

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

export function groupByEra<E extends { id: string }, P extends { era: string }>(list: E[], photos: P[]): { byEra: (E & { items: P[] })[]; loose: P[] } {
  const known = new Set(list.map((era) => era.id))
  return { byEra: list.map((era) => ({ ...era, items: photos.filter((p) => p.era === era.id) })), loose: photos.filter((p) => !known.has(p.era)) }
}
