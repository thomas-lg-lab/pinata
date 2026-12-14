import { describe, expect, it } from 'vitest'
import { matchLang } from '../locales'

describe('matchLang', () => {
  it('takes the first preferred language the party offers, by primary subtag', () => {
    expect(matchLang(['de-DE', 'en-GB', 'fr'], ['fr', 'en'])).toBe('en')
    expect(matchLang(['FR-ca'], ['fr', 'en'])).toBe('fr')
  })

  it('finds nothing when no preferred language is offered', () => {
    expect(matchLang(['de', 'it'], ['fr', 'en'])).toBeNull()
    expect(matchLang(['en'], ['fr'])).toBeNull()
  })
})
