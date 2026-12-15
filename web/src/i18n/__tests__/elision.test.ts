import { describe, expect, it } from 'vitest'
import { grammar } from '../fr/grammar'

const de = (name: string) => grammar.vars({ name, age: 30, birth: '1996', year: '2026', pronoun: 'she' }).de

describe('French elision', () => {
  it('elides before a vowel or an h, not before a consonant or a placeholder', () => {
    expect(de('Alice') + 'Alice').toBe('d’Alice')
    expect(de('Émile') + 'Émile').toBe('d’Émile')
    expect(de('Hélène') + 'Hélène').toBe('d’Hélène')
    expect(de('Paul') + 'Paul').toBe('de Paul')
    expect(de('[PRÉNOM]')).toBe('de ')
  })
})
