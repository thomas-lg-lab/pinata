import { describe, expect, it } from 'vitest'
import { changedElsewhere, ownedKeys, sameValue, translationsChangedElsewhere } from '../configMerge'
import { formOf } from '../rsvpForm'
import type { SiteConfig } from '../types'

const config = (extra: Record<string, unknown>) => extra as unknown as SiteConfig

describe('sameValue', () => {
  it('ignores key order and undefined keys, not values', () => {
    expect(sameValue({ a: 1, b: { c: [1, 2] } }, { b: { c: [1, 2] }, a: 1 })).toBe(true)
    expect(sameValue({ a: 1, b: undefined }, { a: 1 })).toBe(true)
    expect(sameValue({ a: [1, 2] }, { a: [2, 1] })).toBe(false)
    expect(sameValue({ a: null }, { a: {} })).toBe(false)
    expect(sameValue([], {})).toBe(false)
  })
})

describe('changedElsewhere', () => {
  const shown = config({ program: [{ time: '19:00' }], quotes: ['a'], rsvp: { maybe: true, form: [] } })

  it('flags an owned key changed on the server', () => {
    expect(changedElsewhere(['program'], shown, config({ ...shown, program: [{ time: '20:00' }] }))).toEqual(['program'])
  })

  it('ignores keys other tabs own, and a reordered but equal value', () => {
    const fresh = config({ ...shown, quotes: ['b'], rsvp: { form: [], maybe: true } })
    expect(changedElsewhere(['program', 'rsvp'], shown, fresh)).toEqual([])
  })

  it('takes a form never saved and the default form written out for the same thing', () => {
    const unsaved = config({ rsvp: { maybe: true, form: null } })
    const written = config({ rsvp: { maybe: true, form: formOf(unsaved) } })
    expect(changedElsewhere(['rsvp'], unsaved, written)).toEqual([])
    const switchedOff = config({ rsvp: { maybe: true, form: formOf(unsaved).map((item, i) => (i === 0 ? { ...item, on: false } : item)) } })
    expect(changedElsewhere(['rsvp'], unsaved, switchedOff)).toEqual(['rsvp'])
  })
})

describe('ownedKeys', () => {
  it('leaves out the shared translations', () => {
    expect(ownedKeys(config({ program: [], tr: {}, pages: {} }))).toEqual(['program', 'pages'])
  })
})

describe('translationsChangedElsewhere', () => {
  const shown = { en: { quotes: ['Ouch'], dressCode: 'Old' } }

  it('reports a translation the tab writes that someone else saved, even in a language the tab never showed', () => {
    expect(translationsChangedElsewhere(['dressCode', 'venueName'], shown, { en: { ...shown.en, venueName: 'The barn' } })).toBe(true)
    expect(translationsChangedElsewhere(['dressCode'], shown, { ...shown, fr: { dressCode: 'Paillettes' } })).toBe(true)
    expect(translationsChangedElsewhere(['dressCode'], shown, {})).toBe(true)
  })

  it('ignores the translations other tabs write', () => {
    expect(translationsChangedElsewhere(['dressCode', 'venueName'], shown, { en: { quotes: ['Aw'], dressCode: 'Old' } })).toBe(false)
    expect(translationsChangedElsewhere(['dressCode'], undefined, undefined)).toBe(false)
  })
})
