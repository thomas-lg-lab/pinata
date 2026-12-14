import type { SiteConfig } from './types'

type Question = SiteConfig['quiz'][number]

/** Empty answers are dropped; their translations go with them, so the rest still line up by index. */
export function cleanQuestion(q: Question): Question {
  const kept = q.answers.map((text, i) => ({ text: text.trim(), i })).filter((a) => a.text)
  const correct = Math.max(0, kept.findIndex((a) => a.i === q.correct))
  const out: Question = { ...q, q: q.q.trim(), answers: kept.map((a) => a.text), correct }
  if (q.tr) {
    out.tr = Object.fromEntries(
      Object.entries(q.tr).map(([lang, t]) => [lang, { ...t, ...(t?.q !== undefined && { q: t.q.trim() }), ...(t?.answers && { answers: kept.map((a) => (t.answers![a.i] ?? '').trim()) }) }]),
    )
  }
  return out
}

export function cleanQuiz(quiz: Question[]): Question[] {
  return quiz.map(cleanQuestion)
}

/** What guests can actually play: a question with at least two non-empty answers. */
export function playableQuiz(c: SiteConfig): Question[] {
  return c.quiz.map(cleanQuestion).filter((q) => q.q && q.answers.length > 1)
}
