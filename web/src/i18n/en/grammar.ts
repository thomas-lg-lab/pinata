import type { Grammar } from '../locales'

const FORMS = {
  she: { they: 'she', them: 'her', their: 'her', is: 'is', has: 'has' },
  he: { they: 'he', them: 'him', their: 'his', is: 'is', has: 'has' },
  they: { they: 'they', them: 'them', their: 'their', is: 'are', has: 'have' },
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** A date or an hour an organizer typed, after `preposition` unless they started it with one (“until late”, “by June 1”). */
export function afterEn(preposition: string, typed: string): string {
  const text = typed.trim()
  return /^(by|before|until|till|on)\s/i.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : `${preposition} ${text}`
}

// Plain arithmetic, not Intl.PluralRules: the server builds the same texts from this file, and its JavaScript engine has no Intl.
function ordinal(n: number): string {
  const mod100 = n % 100
  const mod10 = n % 10
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`
  return `${n}${mod10 === 1 ? 'st' : mod10 === 2 ? 'nd' : mod10 === 3 ? 'rd' : 'th'}`
}

export const grammar: Grammar = {
  placeholders: { name: '[NAME]', birth: '[BIRTH YEAR]', year: '[YEAR]', years: '[YEARS]' },
  pronouns: { she: 'She / her', he: 'He / him', they: 'They / them' },
  vars: (p) => {
    const f = FORMS[p.pronoun] ?? FORMS.she
    return {
      name: p.name,
      age: String(p.age),
      ageth: ordinal(p.age),
      birthday: p.age >= 1 ? `${ordinal(p.age)} birthday` : 'birthday',
      born: p.birth,
      year: p.year,
      they: f.they,
      They: cap(f.they),
      them: f.them,
      their: f.their,
      Their: cap(f.their),
      is: f.is,
      has: f.has,
    }
  },
  time: (h, m) => `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`,
  help: 'Variables: {name} {age} {ageth} (30th, 21st) {birthday} (30th birthday) {born} {year}. Pronouns: {they} {They} (she, he, they), {them} (her, him, them), {their} {Their} (her, his, their), {is} (is, is, are), {has} (has, has, have). For any other word, {queen|king|monarch} picks the she, he or they form. For a word that agrees with a number, {age:year|years} picks the singular or the plural: it works with {age} and the games’ numbers ({score}, {moves}, {n}).',
}
