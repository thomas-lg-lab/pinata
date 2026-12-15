import { describe, expect, it } from 'vitest'
import { changedElsewhere, ownedKeys, sameValue } from '../configMerge'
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
})

describe('ownedKeys', () => {
  it('leaves out the shared translations', () => {
    expect(ownedKeys(config({ program: [], tr: {}, pages: {} }))).toEqual(['program', 'pages'])
  })
})
