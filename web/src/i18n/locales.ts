import type { Pronoun } from '../lib/types'

export const LOCALE_IDS = ['fr', 'en'] as const
export type Locale = (typeof LOCALE_IDS)[number]

export interface Grammar {
  placeholders: { name: string; birth: string; year: string; years: string }
  pronouns: Record<Pronoun, string>
  /** Variables a template can use, in the order shown to organizers. */
  vars: (p: { name: string; age: number; birth: string; year: string; pronoun: Pronoun }) => Record<string, string>
  help: string
  /** A start time as guests read it, e.g. 19 h 30 or 7:30 pm. */
  time: (hours: number, minutes: number) => string
}

export const LOCALES: Record<Locale, { label: string; date: string }> = {
  fr: { label: 'Français', date: 'fr-FR' },
  en: { label: 'English', date: 'en-GB' },
}

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALE_IDS as readonly string[]).includes(value)
}

export function matchLang(preferred: readonly string[], offered: readonly Locale[]): Locale | null {
  for (const tag of preferred) {
    const base = tag.split('-')[0].toLowerCase()
    if ((offered as readonly string[]).includes(base)) return base as Locale
  }
  return null
}

export const PRONOUN_INDEX: Record<Pronoun, number> = { she: 0, he: 1, they: 2 }
