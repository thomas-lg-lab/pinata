import type { SiteConfig } from './types'

type Question = SiteConfig['quiz'][number]

export function cleanQuestion(q: Question): Question {
  const kept = q.answers.map((text, i) => ({ text: text.trim(), i })).filter((a) => a.text)
  const correct = Math.max(0, kept.findIndex((a) => a.i === q.correct))
  return { ...q, q: q.q.trim(), answers: kept.map((a) => a.text), correct }
}

export function cleanQuiz(quiz: Question[]): Question[] {
  return quiz.map(cleanQuestion)
}

/** What guests can actually play: a question with at least two non-empty answers. */
export function playableQuiz(c: SiteConfig): Question[] {
  return c.quiz.map(cleanQuestion).filter((q) => q.q && q.answers.length > 1)
}
