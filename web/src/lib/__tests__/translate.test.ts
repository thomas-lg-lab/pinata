import { describe, expect, it } from 'vitest'
import { localizeConfig, localizeQuestion, mergeTr, swapDefaultLang, untranslated, untranslatedTexts } from '../translate'
import { cleanQuestion } from '../quiz'
import type { FormQuestion, SiteConfig } from '../types'

const at = (local: string) => new Date(local).toISOString()

function party(extra: Partial<SiteConfig> = {}): SiteConfig {
  return {
    lang: 'fr', langs: ['fr', 'en'], tr: {},
    eventDate: '', timeZone: '', dateLabel: '', startLabel: '', endLabel: '', venueName: '', address: '', city: '', mapsUrl: '', wazeUrl: '',
    dressCode: '', dressCodeText: '', rsvpDeadline: '', signature: '',
    program: [], contacts: [], infoItems: [], quotes: [], quiz: [], eras: null,
    rsvp: { maybe: true, contact: true, maybeDeadline: '', form: null },
    ...extra,
  } as SiteConfig
}

const question: FormQuestion = { kind: 'question', id: 'q1', type: 'choice', label: 'Entrée', options: ['Soupe', 'Salade'], comingOnly: true, tr: { en: { label: 'Starter', options: ['Soup', ''] } } }

describe('localizeConfig', () => {
  it('shows the translations and keeps the main value where one is empty', () => {
    const c = party({ venueName: 'Chez Mia', dressCode: 'Paillettes', tr: { en: { dressCode: 'Glitter', venueName: ' ' } } })
    const en = localizeConfig(c, 'en')
    expect(en.dressCode).toBe('Glitter')
    expect(en.venueName).toBe('Chez Mia')
  })

  it('leaves the default language untouched', () => {
    const c = party({ dressCode: 'Paillettes', tr: { en: { dressCode: 'Glitter' } } })
    expect(localizeConfig(c, 'fr')).toBe(c)
  })

  it('translates list items, quotes, the quiz and era titles, line by line', () => {
    const c = party({
      program: [{ time: '20 h', label: 'Apéro', tr: { en: { time: '8 pm', label: 'Drinks' } } }, { time: '22 h', label: 'Gâteau' }],
      contacts: [{ name: 'Léa', phone: '06', note: 'témoin', tr: { en: { note: 'witness' } } }],
      infoItems: [{ title: 'Parking', text: 'Rue de la gare', tr: { en: { text: 'Station street' } } }],
      quotes: ['Aïe', 'Ouille'],
      tr: { en: { quotes: ['Ouch', ''] } },
      quiz: [{ q: 'Couleur ?', answers: ['Rouge', 'Bleu'], correct: 1, tr: { en: { q: 'Colour?', answers: ['', 'Blue'] } } }],
      eras: [{ id: 'teen', title: 'Ado', years: '', tr: { en: { title: 'Teen' } } }],
      rsvp: { maybe: true, contact: true, maybeDeadline: '1er mai', form: [question] },
    })
    const en = localizeConfig(c, 'en')
    expect(en.program.map((p) => `${p.time} ${p.label}`)).toEqual(['8 pm Drinks', '22 h Gâteau'])
    expect(en.contacts[0].note).toBe('witness')
    expect(en.infoItems[0]).toMatchObject({ title: 'Parking', text: 'Station street' })
    expect(en.quotes).toEqual(['Ouch', 'Ouille'])
    expect(en.quiz[0]).toMatchObject({ q: 'Colour?', answers: ['Rouge', 'Blue'], correct: 1 })
    expect(en.eras![0].title).toBe('Teen')
    expect(en.rsvp.form).toEqual([question])
    expect(en.rsvp.maybeDeadline).toBe('1er mai')
  })

  it('works an untranslated date out in the guest language when the exact date is known', () => {
    const c = party({ eventDate: at('2027-04-17T19:00'), dateLabel: 'Samedi 17 avril', startLabel: '19 h' })
    const en = localizeConfig(c, 'en')
    expect(en.dateLabel).toBe('')
    expect(en.startLabel).toBe('')
    expect(localizeConfig(party({ dateLabel: 'Samedi' }), 'en').dateLabel).toBe('Samedi')
  })
})

describe('localizeQuestion', () => {
  it('shows translated choices but keeps the main option as the value', () => {
    expect(localizeQuestion(question, 'en')).toEqual({ label: 'Starter', choices: [['Soupe', 'Soup'], ['Salade', 'Salade']] })
    expect(localizeQuestion(question, 'fr').choices).toEqual([['Soupe', 'Soupe'], ['Salade', 'Salade']])
  })
})

describe('mergeTr', () => {
  it('replaces only the keys a tab owns', () => {
    const saved = { en: { quotes: ['Ouch'], dressCode: 'Old' } }
    expect(mergeTr(saved, { en: { dressCode: 'Glitter' } }, ['dressCode', 'venueName'])).toEqual({ en: { quotes: ['Ouch'], dressCode: 'Glitter' } })
    expect(mergeTr(saved, { en: { quotes: ['Aw'] } }, ['quotes'])).toEqual({ en: { quotes: ['Aw'], dressCode: 'Old' } })
  })
})

describe('swapDefaultLang', () => {
  it('trades each main value with its translation', () => {
    const c = party({
      dressCode: 'Paillettes', venueName: 'Chez Mia', quotes: ['Aïe', 'Pas la tête'],
      tr: { en: { dressCode: 'Glitter', quotes: ['Ouch', ''] } },
      program: [{ time: '20 h', label: 'Apéro', tr: { en: { label: 'Drinks' } } }],
      rsvp: { maybe: true, contact: true, maybeDeadline: '', form: [question] },
    })
    const swapped = { ...c, ...swapDefaultLang(c, 'en'), lang: 'en' as const }
    expect(swapped.dressCode).toBe('Glitter')
    expect(swapped.venueName).toBe('Chez Mia')
    expect(swapped.quotes).toEqual(['Ouch', 'Pas la tête'])
    expect(swapped.tr).toEqual({ fr: { dressCode: 'Paillettes', quotes: ['Aïe', ''] } })
    expect(swapped.program[0]).toMatchObject({ time: '20 h', label: 'Drinks', tr: { fr: { label: 'Apéro' } } })
    const q = swapped.rsvp.form![0] as FormQuestion
    expect(q).toMatchObject({ label: 'Starter', options: ['Soup', 'Salade'], tr: { fr: { label: 'Entrée', options: ['Soupe', ''] } } })
    expect(localizeConfig(swapped, 'fr').dressCode).toBe('Paillettes')
    const back = { ...swapped, ...swapDefaultLang(swapped, 'fr'), lang: 'fr' as const }
    expect(back.quotes).toEqual(['Aïe', 'Pas la tête'])
    expect(back.tr.en?.quotes).toEqual(['Ouch', ''])
  })

  it('changes nothing when the language stays', () => {
    expect(swapDefaultLang(party(), 'fr')).toEqual({})
  })
})

describe('untranslated', () => {
  it('counts the typed texts without a translation', () => {
    const c = party({
      dressCode: 'Paillettes', venueName: 'Chez Mia',
      tr: { en: { dressCode: 'Glitter' } },
      program: [{ time: '20 h', label: 'Apéro', tr: { en: { time: '8 pm' } } }],
      rsvp: { maybe: true, contact: true, maybeDeadline: '', form: [question] },
    })
    expect(untranslated(c, 'en')).toBe(3)
  })

  it('counts the site texts rewritten in the main language only', () => {
    const c = party({ texts: { fr: { 'hero.title': 'Mia fête ses 30 ans', 'hero.lead': 'Viens', 'rsvp.title': ' ' }, en: { 'hero.lead': 'Come' } } })
    expect(untranslatedTexts(c, 'en')).toBe(1)
    expect(untranslatedTexts(party({}), 'en')).toBe(0)
  })
})

describe('cleanQuestion', () => {
  it('drops the translations of empty answers with them', () => {
    const q = cleanQuestion({ q: ' Q ', answers: ['A', '', 'C'], correct: 2, tr: { en: { answers: ['a', 'b', 'c'] } } })
    expect(q).toMatchObject({ answers: ['A', 'C'], correct: 1, tr: { en: { answers: ['a', 'c'] } } })
  })
})
