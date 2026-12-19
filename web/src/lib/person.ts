import { site } from './site.svelte'
import type { Person, Pronoun, SiteConfig } from './types'
import { bundle, guestLang, uiLang, type Locale } from '../i18n/index.svelte'

const DEFAULT_PERSON: Person = { name: '', pronoun: 'she', birthYear: null, age: 30 }

export function person(config: SiteConfig | null = site.record?.config ?? null): Person {
  return { ...DEFAULT_PERSON, ...(config?.person ?? {}) }
}

/** The celebrated person's name, or the bracketed placeholder while it is not set. */
export function displayName(): string {
  return person().name || bundle(guestLang()).grammar.placeholders.name
}

export function pronouns(lang: Locale = uiLang()): { id: Pronoun; label: string }[] {
  const labels = bundle(lang).grammar.pronouns
  return (Object.keys(labels) as Pronoun[]).map((id) => ({ id, label: labels[id] }))
}
