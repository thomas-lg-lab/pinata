import { LOCALE_IDS, type Grammar, type Locale } from './locales'
import { grammar as frGrammar } from './fr/grammar'
import { grammar as enGrammar } from './en/grammar'
import type { Pronoun } from '../lib/types'

const GRAMMARS: Record<Locale, Grammar> = { fr: frGrammar, en: enGrammar }

export interface TemplatePerson {
  name: string
  age: number
  birthYear: number | null
  pronoun: Pronoun
}

/**
 * The variables of every language are known, the asked language's winning: an organizer's text with no translation is
 * shown in its own language, with its own variables ({prenom}, {de}), to guests who read another one. The site and the
 * server both fill templates with these, so a text reads the same in the page, the share preview and the e-mail.
 */
export function templateVars(p: TemplatePerson, lang: Locale): Record<string, string> {
  const varsIn = (l: Locale) => {
    const grammar = GRAMMARS[l]
    const ph = grammar.placeholders
    return grammar.vars({
      name: p.name || ph.name,
      age: p.age,
      birth: p.birthYear ? String(p.birthYear) : ph.birth,
      year: p.birthYear ? String(p.birthYear + p.age) : ph.year,
      pronoun: p.pronoun,
    })
  }
  const vars: Record<string, string> = {}
  for (const l of LOCALE_IDS) if (l !== lang) Object.assign(vars, varsIn(l))
  return Object.assign(vars, varsIn(lang))
}
