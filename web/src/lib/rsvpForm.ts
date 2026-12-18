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

const newOptionId = () => 'o' + Math.random().toString(36).slice(2, 10)

/** A question saved before options had ids, or by hand without them, uses its option texts as ids: what answers held then. */
export function optionIdsOf(q: Pick<FormQuestion, 'options' | 'optionIds'>): string[] {
  return q.optionIds?.length === q.options.length ? q.optionIds : q.options
}

/**
 * The options after an edit of their text area, one per line. A line keeps its id when only its text changed, so a
 * corrected typo keeps its answers; a line that went away takes its translations with it instead of shifting the
 * others up. The edit is found as the lines between the unchanged start and the unchanged end.
 *
 * Position alone cannot tell which half of a cut line is the option that had answers, nor follow a line cut here and
 * pasted there: a line holding the exact text of an option of `saved` (the question as guests answered it) takes
 * that option's id back, with its translations.
 */
export function withOptions(q: FormQuestion, lines: string[], saved?: Pick<FormQuestion, 'options' | 'optionIds' | 'tr'>): FormQuestion {
  const ids = q.optionIds?.length === q.options.length ? q.optionIds : q.options.map(newOptionId)
  let start = 0
  while (start < q.options.length && start < lines.length && q.options[start] === lines[start]) start++
  let end = 0
  while (end < q.options.length - start && end < lines.length - start && q.options[q.options.length - 1 - end] === lines[lines.length - 1 - end]) end++
  const slots: { id: string; from: number; savedFrom?: number }[] = lines.map((_, i) => {
    const from = i >= lines.length - end ? i - lines.length + q.options.length : i < q.options.length - end ? i : -1
    return { id: from === -1 ? newOptionId() : ids[from], from }
  })
  const savedIds = saved?.optionIds && saved.optionIds.length === saved.options.length ? saved.optionIds : []
  const settled = (i: number) => {
    const k = savedIds.indexOf(slots[i].id)
    return k !== -1 && saved!.options[k] === lines[i]
  }
  savedIds.forEach((id, k) => {
    const holder = slots.findIndex((slot) => slot.id === id)
    if (holder !== -1 && lines[holder] === saved!.options[k]) return
    const target = lines.findIndex((line, i) => line === saved!.options[k] && !settled(i))
    if (target === -1) return
    slots[target] = holder === -1 ? { id, from: -1, savedFrom: k } : { id, from: slots[holder].from }
    if (holder !== -1) slots[holder] = { id: newOptionId(), from: -1 }
  })
  const out: FormQuestion = { ...q, options: lines, optionIds: slots.map((slot) => slot.id) }
  if (q.tr) {
    out.tr = Object.fromEntries(
      Object.entries(q.tr).map(([lang, t]) => {
        const savedTexts = (saved?.tr as Record<string, { options?: string[] } | undefined> | undefined)?.[lang]?.options ?? []
        const kept = (slot: (typeof slots)[number]) =>
          slot.from !== -1 ? (t?.options?.[slot.from] ?? '') : slot.savedFrom !== undefined ? (savedTexts[slot.savedFrom] ?? '') : ''
        return [lang, { ...t, ...(t?.options && { options: slots.map(kept) }) }]
      }),
    )
  }
  return out
}

/** Empty options are dropped with their ids and translations, so the rest still line up by index. */
export function cleanFormQuestion(q: FormQuestion): FormQuestion {
  const ids = q.optionIds?.length === q.options.length ? q.optionIds : q.options.map(newOptionId)
  const kept = q.type === 'choice' ? q.options.map((text, i) => ({ text: text.trim(), i })).filter((o) => o.text) : []
  const out: FormQuestion = { ...q, label: q.label.trim(), options: kept.map((o) => o.text), optionIds: kept.map((o) => ids[o.i]) }
  if (q.tr) {
    out.tr = Object.fromEntries(
      Object.entries(q.tr).map(([lang, t]) => [lang, { ...t, ...(t?.options && { options: kept.map((o) => (t.options![o.i] ?? '').trim()) }) }]),
    )
  }
  return out
}

export type FormProblem = 'label' | 'options'

/** What keeps each question from being saved, by question id, judged on the question as it will be saved. */
export function formProblems(items: FormItem[]): Record<string, FormProblem> {
  return Object.fromEntries(
    items.flatMap((item): [string, FormProblem][] => {
      if (item.kind !== 'question') return []
      const q = cleanFormQuestion(item)
      if (!q.label) return [[q.id, 'label']]
      return q.type === 'choice' && q.options.length < 2 ? [[q.id, 'options']] : []
    }),
  )
}

type Answered = { answers?: Record<string, string | boolean> }

/** The option ids the replies picked for `q`, to tell which removed options are still worth remembering. */
export function pickedOptions(q: FormQuestion, replies: Answered[]): Set<string> {
  return new Set(replies.map((r) => optionId(q, r.answers?.[q.id])).filter((id) => typeof id === 'string'))
}

/**
 * `q` with the options it lost since `saved` remembered by their text; one that came back is forgotten again, and so
 * is one that no reply picked, when `picked` tells.
 */
export function withRetired(q: FormQuestion, saved: FormQuestion | undefined, picked?: ReadonlySet<string>): FormQuestion {
  if (!saved) return q
  const current = new Set(optionIdsOf(q))
  const retired = { ...saved.retired, ...Object.fromEntries(optionIdsOf(saved).map((id, i) => [id, saved.options[i]])) }
  for (const id of Object.keys(retired)) if (current.has(id) || (picked && !picked.has(id))) delete retired[id]
  const { retired: _, ...rest } = q
  return Object.keys(retired).length ? { ...rest, retired } : rest
}

/**
 * The questions `form` lost since `saved`, with those lost before, so their answers keep a wording in the export.
 * When `replies` tells, a question nobody answered is forgotten.
 */
export function removedQuestions(form: FormItem[], saved: Pick<SiteConfig, 'rsvp'>, replies?: Answered[]): FormQuestion[] {
  const kept = new Set(form.filter((i) => i.kind === 'question').map((i) => i.id))
  const answered = replies && new Set(replies.flatMap((r) => Object.keys(r.answers ?? {})))
  const lost = new Map<string, FormQuestion>()
  for (const q of [...(saved.rsvp.removedQuestions ?? []), ...questionsOf(saved)]) {
    if (!kept.has(q.id) && (!answered || answered.has(q.id))) lost.set(q.id, q)
  }
  return [...lost.values()]
}

/** The form as guests will get it once saved: questions cleaned, and those without a label left out since saving refuses them. */
export function previewForm(form: FormItem[]): FormItem[] {
  return form.flatMap((i): FormItem[] => {
    if (i.kind !== 'question') return [i]
    const q = cleanFormQuestion(i)
    return q.label ? [q] : []
  })
}

/** A choice answer as its option's id. One stored before options had ids holds the option's text, in the main language or another. */
export function optionId(q: FormQuestion, value: string | boolean | undefined): string | boolean | undefined {
  const ids = optionIdsOf(q)
  if (q.type !== 'choice' || typeof value !== 'string' || ids.includes(value)) return value
  for (const texts of [q.options, ...Object.values(q.tr ?? {}).map((tr) => tr?.options ?? [])]) {
    const i = texts.indexOf(value)
    if (i !== -1 && ids[i] !== undefined) return ids[i]
  }
  return value
}

export function answersById(questions: FormQuestion[], answers: Record<string, string | boolean>): Record<string, string | boolean> {
  const out = { ...answers }
  for (const q of questions) if (out[q.id] !== undefined) out[q.id] = optionId(q, out[q.id])!
  return out
}

/** An answer whose option was removed since shows the text the option had, or as it was stored when that is unknown. */
export function answerText(q: FormQuestion, value: string | boolean | undefined, yes: string, no: string): string {
  if (value === undefined || value === '') return ''
  if (q.type === 'yesno') return value === true ? yes : value === false ? no : ''
  const id = optionId(q, value)
  if (q.type !== 'choice' || typeof id !== 'string') return String(value)
  const i = optionIdsOf(q).indexOf(id)
  if (i !== -1) return q.options[i]
  return q.retired && Object.hasOwn(q.retired, id) ? q.retired[id] : String(value)
}
