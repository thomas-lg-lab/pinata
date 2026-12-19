import { afterEach, describe, expect, it, vi } from 'vitest'
import { plural } from '../plural'
import { fillTemplate } from '../fill'
import { message, type Msg, type Vars } from '../message'
import { LOCALE_IDS, PRONOUN_INDEX, type Locale } from '../locales'
import { grammar as frGrammar } from '../fr/grammar'
import { grammar as enGrammar } from '../en/grammar'
import { texts as frTexts } from '../fr/template'
import { texts as enTexts } from '../en/template'
import { guest as frGuest } from '../fr/guest'
import { guest as enGuest } from '../en/guest'
import { admin as frAdmin } from '../fr/admin'
import { admin as enAdmin } from '../en/admin'
import type { Pronoun } from '../../lib/types'

const GRAMMARS = { fr: frGrammar, en: enGrammar }
const TEXTS = { fr: frTexts, en: enTexts }
const GUEST: Record<Locale, Record<string, Msg>> = { fr: frGuest, en: enGuest }
const ADMIN: Record<Locale, Record<string, Msg>> = { fr: frAdmin, en: enAdmin }

function template(lang: Locale, key: keyof typeof frTexts, age: number, extra: Record<string, number> = {}, pronoun: Pronoun = 'she'): string {
  const vars = GRAMMARS[lang].vars({ name: 'Mia', age, birth: '1996', year: '2026', pronoun })
  const counts = Object.fromEntries(Object.entries(extra).map(([k, v]) => [k, String(v)]))
  return fillTemplate(TEXTS[lang][key], { ...vars, ...counts }, PRONOUN_INDEX[pronoun], lang)
}

const nb = (s: string) => s.replace(/\u00a0/g, ' ')
const ui = (table: Record<string, Msg>, key: string, vars: Vars) => nb(message(table, key, vars))
const words = (expected: string) => new RegExp(`(^|\\s)${expected}(?!\\p{L})`, 'u')

afterEach(() => vi.unstubAllGlobals())

describe('plural', () => {
  it('takes the singular for 1 only in English, for 0 and 1 in French', () => {
    expect([0, 1, 2].map((n) => plural('en', n, 'day', 'days'))).toEqual(['days', 'day', 'days'])
    expect([0, 1, 2].map((n) => plural('fr', n, 'jour', 'jours'))).toEqual(['jour', 'jour', 'jours'])
  })

  it('reads a count given as text, and takes the plural for what is not a number', () => {
    expect(plural('en', '1', 'day', 'days')).toBe('day')
    expect(plural('fr', '??', 'jour', 'jours')).toBe('jours')
  })

  // The server renders some texts in an engine without Intl: its written-out rules must give what Intl gives.
  it.each(LOCALE_IDS)('gives the same answer without Intl (%s)', (lang) => {
    const numbers = [...Array.from({ length: 2001 }, (_, i) => i), 1.5, 0.5, 2.5, -1, -2, 1e6, 2e6, NaN]
    const withIntl = numbers.map((n) => plural(lang, n, 'one', 'other'))
    vi.stubGlobal('Intl', undefined)
    expect(numbers.map((n) => plural(lang, n, 'one', 'other'))).toEqual(withIntl)
  })
})

describe('fillTemplate', () => {
  const vars = { age: '1', name: 'Mia' }

  it('picks the form that agrees with a variable', () => {
    expect([0, 1, 2].map((n) => fillTemplate('{n} {n:year|years}', { n: String(n) }, 0, 'en'))).toEqual(['0 years', '1 year', '2 years'])
    expect([0, 1, 2].map((n) => fillTemplate('{n} {n:an|ans}', { n: String(n) }, 0, 'fr'))).toEqual(['0 an', '1 an', '2 ans'])
  })

  it('keeps a single form whatever the count', () => {
    expect(fillTemplate('{age:fois}', { age: '3' }, 0, 'fr')).toBe('fois')
  })

  // How templates were filled before counts existed: organizers' stored texts must read the same.
  const before = (template: string, index: number) =>
    template.replace(/\{([^{}]*)\}/g, (match, inner: string) => {
      if (inner.includes('|')) return inner.split('|')[index] ?? ''
      return Object.hasOwn(vars, inner) ? vars[inner as keyof typeof vars] : match
    })

  it.each(['{Reine:|Roi:} {name}', '{Note:a|b}', '{agee:an|ans}', '{x:y}', '{Reine:|Roi:|Monarque:}', 'Heure: {a|b|c}', '{age}: {name}'])(
    'reads a stored text with a colon as before, unless it counts a variable (%s)',
    (stored) => {
      ;[0, 1, 2].forEach((index) => expect(fillTemplate(stored, vars, index, 'fr')).toBe(before(stored, index)))
    },
  )

  // A regular expression read this in about a second per 50,000 characters, the time growing with the square of the length.
  it('reads a long text between braces with several bars in linear time', () => {
    const long = `age:${'x'.repeat(50_000)}`
    const start = performance.now()
    expect(fillTemplate(`{${long}||}`, vars, 0, 'fr')).toBe(long)
    expect(performance.now() - start).toBeLessThan(500)
  })

  it('still fills variables and pronoun forms', () => {
    expect(fillTemplate('{name} {queen|king|monarch} {s|s|}{x}', vars, 2, 'en')).toBe('Mia monarch {x}')
    expect(fillTemplate('{fière|fier|fier·e}', vars, 1, 'fr')).toBe('fier')
  })
})

describe('the age in the default texts', () => {
  it.each([
    [0, '0 an'],
    [1, '1 an'],
    [2, '2 ans'],
  ])('agrees in French (%i)', (age, years) => {
    expect(nb(template('fr', 'home.titleRest', age))).toBe(`a ${years}.`)
    expect(template('fr', 'share.title', age)).toBe(`Mia a ${years}`)
    expect(nb(template('fr', 'gallery.lead', age))).toMatch(new RegExp(`^${years} d’archives`))
  })

  it('names the birthday in French: « le premier anniversaire », then « les N ans »', () => {
    expect([0, 1, 2].map((age) => nb(template('fr', 'calendar.summary', age)))).toEqual(['L’anniversaire de Mia', 'Le premier anniversaire de Mia', 'Les 2 ans de Mia'])
    expect([0, 1, 2].map((age) => nb(template('fr', 'mail.subject', age)))).toEqual([
      'Ta réponse pour l’anniversaire de Mia',
      'Ta réponse pour le premier anniversaire de Mia',
      'Ta réponse pour les 2 ans de Mia',
    ])
    expect(nb(template('fr', 'mail.sender', 2))).toBe('Les 2 ans de Mia')
  })

  it('agrees in English', () => {
    expect([0, 1, 2].map((age) => template('en', 'gallery.lead', age).split(' of ')[0])).toEqual(['0 years', '1 year', '2 years'])
  })
})

describe('the counts of the games', () => {
  it.each([
    ['en', 'game.bonk.end', 'score', ['0 bonks', '1 bonk', '2 bonks']],
    ['en', 'game.catch.end', 'score', ['0 times', '1 time', '2 times']],
    ['en', 'game.memory.won', 'moves', ['0 moves', '1 move', '2 moves']],
    ['en', 'game.quiz.text', 'n', ['0 questions', '1 question', '2 questions']],
    ['fr', 'game.bonk.end', 'score', ['0 coup', '1 coup', '2 coups']],
    ['fr', 'game.memory.won', 'moves', ['0 coup', '1 coup', '2 coups']],
    ['fr', 'game.quiz.text', 'n', ['0 question', '1 question', '2 questions']],
  ] as const)('%s %s agrees with {%s}', (lang, key, name, expected) => {
    const filled = [0, 1, 2].map((n) => nb(template(lang, key, 30, { [name]: n })))
    filled.forEach((text, n) => expect(text).toMatch(words(expected[n])))
  })

  it.each([
    ['en', ['0 moves', '1 move', '2 moves']],
    ['fr', ['0 coup', '1 coup', '2 coups']],
  ] as const)('counts the memory moves (%s)', (lang, expected) => {
    expect([0, 1, 2].map((n) => ui(GUEST[lang], 'memory.moves', { n }))).toEqual(expected)
  })
})

describe('the countdown', () => {
  it.each([
    ['en', ['days', 'day', 'days'], ['seconds', 'second', 'seconds']],
    ['fr', ['jour', 'jour', 'jours'], ['seconde', 'seconde', 'secondes']],
  ] as const)('names each unit in the number it follows (%s)', (lang, days, seconds) => {
    expect([0, 1, 2].map((n) => ui(GUEST[lang], 'countdown.days', { n }))).toEqual(days)
    expect([0, 1, 2].map((n) => ui(GUEST[lang], 'countdown.seconds', { n }))).toEqual(seconds)
  })

  it.each(LOCALE_IDS)('takes the plural while the date is unknown (%s)', (lang) => {
    expect(ui(GUEST[lang], 'countdown.hours', {})).toBe(lang === 'fr' ? 'heures' : 'hours')
  })
})

describe('the counts of the backstage and the invitation', () => {
  it.each([
    ['en', 'eras.photos', ['0 photos', '1 photo', '2 photos']],
    ['fr', 'eras.photos', ['0 photo', '1 photo', '2 photos']],
    ['en', 'replies.needCount', ['0 need a ride', '1 needs a ride', '2 need a ride']],
    ['fr', 'replies.needCount', ['0 en cherche un', '1 en cherche un', '2 en cherchent un']],
    ['en', 'ready.blocking', ['0 things', '1 thing', '2 things']],
    ['fr', 'guestView.gamesOn', ['0 jeu allumé', '1 jeu allumé', '2 jeux allumés']],
    ['en', 'ready.translations.todo', ['0 texts have', '1 text has', '2 texts have']],
    ['fr', 'ready.translations.todo', ['0 texte sans', '1 texte sans', '2 textes sans']],
  ] as const)('%s %s agrees with its count', (lang, key, expected) => {
    ;[0, 1, 2].forEach((n) => expect(ui(ADMIN[lang], key, { n })).toMatch(words(expected[n])))
  })

  it('agrees the verb with the photos that lose their era, in French', () => {
    expect(ui(ADMIN.fr, 'eras.removeConfirm', { n: 1 })).toMatch(/^1 photo n’aura plus d’époque et s’affichera /)
    expect(ui(ADMIN.fr, 'eras.removeConfirm', { n: 2 })).toMatch(/^2 photos n’auront plus d’époque et s’afficheront /)
  })

  it.each([
    [0, 'Mia fête son 0 an et'],
    [1, 'Mia fête son premier anniversaire et'],
    [2, 'Mia fête ses 2 ans et'],
    ['[?]', 'Mia fête ses [?] ans et'],
  ])('agrees the age of the invitation, in French (%s)', (age, start) => {
    expect(ui(GUEST.fr, 'invite.message', { name: 'Mia', age, url: 'u' }).startsWith(start)).toBe(true)
  })

  it.each([
    [0, 'Mia is turning 0 and'],
    [1, 'Mia is turning 1 and'],
    [2, 'Mia is turning 2 and'],
  ])('gives the age of the invitation, in English (%s)', (age, start) => {
    expect(ui(GUEST.en, 'invite.message', { name: 'Mia', age, url: 'u' }).startsWith(start)).toBe(true)
  })
})
