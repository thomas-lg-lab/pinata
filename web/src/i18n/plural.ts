import type { Locale } from './locales'

// PocketBase's JavaScript engine has no Intl, and it renders some template texts itself (share tags, e-mail): there,
// the same rules written out, which a test holds to Intl.PluralRules.
const WITHOUT_INTL: Record<Locale, (n: number) => boolean> = {
  fr: (n) => Math.abs(n) < 2,
  en: (n) => Math.abs(n) === 1,
}

const rules: Partial<Record<Locale, Intl.PluralRules>> = {}

function isOne(lang: Locale, n: number): boolean {
  if (typeof Intl === 'undefined') return WITHOUT_INTL[lang](n)
  const rule = (rules[lang] ??= new Intl.PluralRules(lang))
  return rule.select(n) === 'one'
}

/** `one` when `n` takes the singular in `lang` (1 in English, 0 and 1 in French), `other` otherwise. */
export function plural(lang: Locale, n: number | string, one: string, other: string): string {
  return isOne(lang, Number(n)) ? one : other
}
