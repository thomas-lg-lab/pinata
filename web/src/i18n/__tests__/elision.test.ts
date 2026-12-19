import { describe, expect, it } from 'vitest'
import { deFr, grammar } from '../fr/grammar'
import { admin } from '../fr/admin'

const de = (name: string) => grammar.vars({ name, age: 30, birth: '1996', year: '2026', pronoun: 'she' }).de

describe('French elision', () => {
  it('elides before a vowel, an h or a y sounded as a vowel, not before a consonant or a placeholder', () => {
    expect(de('Alice') + 'Alice').toBe('d’Alice')
    expect(de('Émile') + 'Émile').toBe('d’Émile')
    expect(de('Hélène') + 'Hélène').toBe('d’Hélène')
    expect(de('Paul') + 'Paul').toBe('de Paul')
    expect(de('Yasmine') + 'Yasmine').toBe('de Yasmine')
    expect(de('Yves') + 'Yves').toBe('d’Yves')
    expect(de('Yvonne') + 'Yvonne').toBe('d’Yvonne')
    expect(de('Yann') + 'Yann').toBe('de Yann')
    expect(de('[PRÉNOM]')).toBe('de ')
  })

  it('also elides before a guest’s name', () => {
    const label = admin['replies.deleteLabel'] as (v: Record<string, string>) => string
    expect(label({ name: 'Inès' })).toBe('Supprimer la réponse d’Inès')
    expect(deFr('Léo')).toBe('de ')
  })
})
