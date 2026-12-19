import { describe, expect, it } from 'vitest'
import { message, type Msg } from '../message'
import { fillTemplate } from '../fill'
import { PRONOUN_INDEX, type Locale } from '../locales'
import { templateVars } from '../vars'
import { texts as frTexts } from '../fr/template'
import { texts as enTexts } from '../en/template'
import { guest as frGuest } from '../fr/guest'
import { guest as enGuest } from '../en/guest'
import { admin as enAdmin } from '../en/admin'

const GUEST: Record<Locale, Record<string, Msg>> = { fr: frGuest, en: enGuest }
const TEXTS = { fr: frTexts, en: enTexts }
const nb = (s: string) => s.replace(/ /g, ' ')
const ui = (lang: Locale, key: string, vars: Record<string, string>) => nb(message(GUEST[lang], key, vars))

function render(lang: Locale, template: string, name: string, age: number): string {
  const vars = templateVars({ name, age, birthYear: 1996, pronoun: 'she' }, lang)
  return nb(fillTemplate(template, vars, PRONOUN_INDEX.she, lang))
}

describe('the birthday in the calendar and the e-mails', () => {
  it.each([
    [0, 'Mia', 'L’anniversaire de Mia', 'Ta réponse pour l’anniversaire de Mia'],
    [1, 'Mia', 'Le premier anniversaire de Mia', 'Ta réponse pour le premier anniversaire de Mia'],
    [2, 'Mia', 'Les 2 ans de Mia', 'Ta réponse pour les 2 ans de Mia'],
    [1, 'Inès', 'Le premier anniversaire d’Inès', 'Ta réponse pour le premier anniversaire d’Inès'],
    [30, 'Yves', 'Les 30 ans d’Yves', 'Ta réponse pour les 30 ans d’Yves'],
  ])('reads in French (%i, %s)', (age, name, title, subject) => {
    expect(render('fr', TEXTS.fr['calendar.summary'], name, age)).toBe(title)
    expect(render('fr', TEXTS.fr['mail.sender'], name, age)).toBe(title)
    expect(render('fr', TEXTS.fr['mail.subject'], name, age)).toBe(subject)
  })

  it.each([
    [0, 'Mia', 'Mia’s birthday'],
    [1, 'Mia', 'Mia’s 1st birthday'],
    [2, 'Mia', 'Mia’s 2nd birthday'],
    [21, 'Ava', 'Ava’s 21st birthday'],
  ])('reads in English (%i, %s)', (age, name, title) => {
    expect(render('en', TEXTS.en['calendar.summary'], name, age)).toBe(title)
    expect(render('en', TEXTS.en['mail.sender'], name, age)).toBe(title)
    expect(render('en', TEXTS.en['mail.subject'], name, age)).toBe(`Your reply for ${title}`)
  })

  // What organizers stored keeps its words: the new variables are only in the default texts.
  it('renders a stored text written with the old wording as before', () => {
    expect(render('fr', '{age:Le|Les} {age} {age:an|ans} {de}{prenom}', 'Mia', 1)).toBe('Le 1 an de Mia')
    expect(render('en', '{name}’s {ageth} birthday', 'Mia', 1)).toBe('Mia’s 1st birthday')
  })

  it('fills a text left in the other language with that language’s variables', () => {
    expect(render('en', '{Anniversaire} {de}{prenom}', 'Inès', 1)).toBe('Le premier anniversaire d’Inès')
    expect(render('fr', '{name}’s {birthday}', 'Mia', 2)).toBe('Mia’s 2nd birthday')
  })
})

describe('a date or an hour the organizers typed, after a preposition', () => {
  it.each([
    ['1er juin', 'Réponse attendue avant le 1er juin'],
    ['le 1er juin', 'Réponse attendue avant le 1er juin'],
    ['Le samedi 1er juin', 'Réponse attendue avant le samedi 1er juin'],
    ['avant midi le 1er juin', 'Réponse attendue avant midi le 1er juin'],
    ['l’été prochain', 'Réponse attendue avant l’été prochain'],
    ['Lundi 2 juin', 'Réponse attendue avant le lundi 2 juin'],
    ['Avant le 1er juin', 'Réponse attendue avant le 1er juin'],
    ['la mi-juin', 'Réponse attendue avant la mi-juin'],
    ['Les vacances', 'Réponse attendue avant les vacances'],
    ['fin mai', 'Réponse attendue avant fin mai'],
    ['Pâques', 'Réponse attendue avant Pâques'],
    ['Lausanne', 'Réponse attendue avant Lausanne'],
    ['le lendemain', 'Réponse attendue avant le lendemain'],
    ['juin', 'Réponse attendue avant juin'],
    ['Juin 2027', 'Réponse attendue avant juin 2027'],
    ['mai', 'Réponse attendue avant mai'],
  ])('reads in French (%s)', (date, expected) => {
    expect(ui('fr', 'home.deadline', { date })).toBe(expected)
    expect(ui('fr', 'rsvp.deadline', { date })).toBe(expected.replace(' attendue', '') + '.')
  })

  it('counts down to a typed date without doubling the article, in French', () => {
    expect(ui('fr', 'countdown.until', { label: 'Samedi 17 avril à 19 h' })).toBe('Compte à rebours jusqu’au samedi 17 avril à 19 h')
    expect(ui('fr', 'countdown.until', { label: 'la mi-juin' })).toBe('Compte à rebours jusqu’à la mi-juin')
    expect(ui('fr', 'countdown.until', { label: 'les vacances' })).toBe('Compte à rebours jusqu’aux vacances')
    expect(ui('fr', 'countdown.until', { label: 'le 17 avril' })).toBe('Compte à rebours jusqu’au 17 avril')
    expect(ui('fr', 'countdown.until', { label: 'Juin 2027' })).toBe('Compte à rebours jusqu’en juin 2027')
  })

  it.each([
    ['fr', '3 h', 'De 19 h jusqu’à 3 h.'],
    ['fr', 'jusqu’au bout de la nuit', 'De 19 h jusqu’au bout de la nuit.'],
    ['fr', 'l’aube', 'De 19 h jusqu’à l’aube.'],
    ['fr', 'le bout de la nuit', 'De 19 h jusqu’au bout de la nuit.'],
    ['fr', 'au petit matin', 'De 19 h jusqu’au petit matin.'],
    ['fr', 'les premières lueurs', 'De 19 h jusqu’aux premières lueurs.'],
    ['fr', 'Jusqu’à 3 h', 'De 19 h jusqu’à 3 h.'],
    ['en', 'Until late', 'From 19 h until late.'],
    ['en', '3 am', 'From 19 h until 3 am.'],
    ['en', 'until late', 'From 19 h until late.'],
  ] as const)('gives the hours without doubling “until” (%s, %s)', (lang, end, expected) => {
    expect(ui(lang, 'infos.hours', { start: '19 h', end })).toBe(expected)
  })

  it.each([
    ['June 1', 'Please reply by June 1'],
    ['by June 1', 'Please reply by June 1'],
    ['before Friday', 'Please reply before Friday'],
    ['By Friday', 'Please reply by Friday'],
  ])('reads in English (%s)', (date, expected) => {
    expect(ui('en', 'home.deadline', { date })).toBe(expected)
    expect(ui('en', 'rsvp.maybeDeadline', { date })).toBe(expected.replace('Please reply', 'Final answer') + '.')
  })
})

describe('the English article before a language code', () => {
  it('does not write “a EN field”', () => {
    const hint = message(enAdmin, 'tr.hint', { lang: 'EN', name: 'English' })
    expect(hint).not.toMatch(/\ba [AEFHILMNORSX][A-Z]\b/)
  })
})
