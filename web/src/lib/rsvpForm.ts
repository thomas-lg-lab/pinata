import type { FormBlockId, FormItem, FormQuestion, SiteConfig } from './types'

export const FORM_BLOCKS: FormBlockId[] = ['guests', 'diet', 'lodging', 'carpool', 'song', 'message']

/** Blocks shown only to guests who are coming. */
export const COMING_ONLY_BLOCKS: FormBlockId[] = ['guests', 'diet', 'lodging', 'carpool', 'song']

/** Built-in blocks missing from a saved form are appended, switched on, so a block added in code never disappears. */
export function formOf(c: Pick<SiteConfig, 'rsvp'>): FormItem[] {
  const saved = Array.isArray(c.rsvp.form) ? c.rsvp.form : []
  const items = saved.filter((i) => (i.kind === 'block' ? FORM_BLOCKS.includes(i.id) : i.kind === 'question' && !!i.id))
  const seen = new Set(items.filter((i) => i.kind === 'block').map((i) => i.id))
  return [...items, ...FORM_BLOCKS.filter((id) => !seen.has(id)).map((id): FormItem => ({ kind: 'block', id, on: true }))]
}

export function blockOn(c: Pick<SiteConfig, 'rsvp'>, id: FormBlockId): boolean {
  return formOf(c).some((i) => i.kind === 'block' && i.id === id && i.on)
}

export function questionsOf(c: Pick<SiteConfig, 'rsvp'>): FormQuestion[] {
  return formOf(c).filter((i): i is FormQuestion => i.kind === 'question')
}

export function newQuestion(): FormQuestion {
  return { kind: 'question', id: 'q' + Math.random().toString(36).slice(2, 10), type: 'text', label: '', options: [], comingOnly: true }
}

/** A choice answer as its main option: one saved before the default language changed may still hold the other language's. */
export function mainOption(q: FormQuestion, value: string | boolean | undefined): string | boolean | undefined {
  if (q.type !== 'choice' || typeof value !== 'string' || q.options.includes(value)) return value
  for (const tr of Object.values(q.tr ?? {})) {
    const i = tr?.options?.indexOf(value) ?? -1
    if (i !== -1 && q.options[i] !== undefined) return q.options[i]
  }
  return value
}

export function mainAnswers(questions: FormQuestion[], answers: Record<string, string | boolean>): Record<string, string | boolean> {
  const out = { ...answers }
  for (const q of questions) if (out[q.id] !== undefined) out[q.id] = mainOption(q, out[q.id])!
  return out
}

export function answerText(q: FormQuestion, value: string | boolean | undefined, yes: string, no: string): string {
  if (value === undefined || value === '') return ''
  if (q.type === 'yesno') return value === true ? yes : value === false ? no : ''
  return String(mainOption(q, value))
}
