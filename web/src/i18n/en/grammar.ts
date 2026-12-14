import type { Grammar } from '../locales'

const FORMS = {
  elle: { they: 'she', them: 'her', their: 'her', is: 'is', has: 'has' },
  il: { they: 'he', them: 'him', their: 'his', is: 'is', has: 'has' },
  iel: { they: 'they', them: 'them', their: 'their', is: 'are', has: 'have' },
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

function ordinal(n: number): string {
  const suffix = new Intl.PluralRules('en', { type: 'ordinal' }).select(n)
  return `${n}${{ one: 'st', two: 'nd', few: 'rd' }[suffix as 'one' | 'two' | 'few'] ?? 'th'}`
}

export const grammar: Grammar = {
  placeholders: { name: '[NAME]', birth: '[BIRTH YEAR]', year: '[YEAR]', years: '[YEARS]' },
  pronouns: { elle: 'She / her', il: 'He / him', iel: 'They / them' },
  vars: (p) => {
    const f = FORMS[p.pronoun] ?? FORMS.elle
    return {
      name: p.name,
      age: String(p.age),
      ageth: ordinal(p.age),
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
  help: 'Variables: {name} {age} {ageth} (30th, 21st) {born} {year}. Pronouns: {they} {They} (she, he, they), {them} (her, him, them), {their} {Their} (her, his, their), {is} (is, is, are), {has} (has, has, have). For any other word, {queen|king|monarch} picks the she, he or they form.',
}
