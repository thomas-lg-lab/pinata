import { describe, expect, it } from 'vitest'
import { cleanQuestion, playableQuiz } from '../quiz'
import type { SiteConfig } from '../types'

describe('cleanQuestion', () => {
  it('drops empty answers and keeps the right answer pointed at the same text', () => {
    const q = cleanQuestion({ q: ' Cake? ', answers: ['', 'Lemon', '  ', 'Chocolate'], correct: 3 })
    expect(q).toEqual({ q: 'Cake?', answers: ['Lemon', 'Chocolate'], correct: 1 })
  })

  it('falls back to the first answer when the right one was emptied', () => {
    expect(cleanQuestion({ q: 'x', answers: ['a', '', 'b'], correct: 1 }).correct).toBe(0)
  })
})

describe('playableQuiz', () => {
  it('keeps only questions with a text and at least two answers', () => {
    const quiz = [
      { q: 'ok', answers: ['a', 'b'], correct: 0 },
      { q: '', answers: ['a', 'b'], correct: 0 },
      { q: 'one answer', answers: ['a', ''], correct: 0 },
    ]
    expect(playableQuiz({ quiz } as SiteConfig).map((q) => q.q)).toEqual(['ok'])
  })
})
