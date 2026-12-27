import { describe, expect, it } from 'vitest'
import { FORM_BLOCKS, answerText, blockOn, cleanFormQuestion, formOf, formProblems, optionId, optionIdsOf, pickedOptions, previewForm, questionsOf, removedQuestions, withOptions, withRetired } from '../rsvpForm'
import type { FormItem, FormQuestion, SiteConfig } from '../types'

const cfg = (form?: FormItem[]) => ({ rsvp: { maybe: true, form } }) as unknown as Pick<SiteConfig, 'rsvp'>
const question: FormQuestion = { kind: 'question', id: 'q1', type: 'yesno', label: 'Vegan?', options: [], comingOnly: true }

describe('formOf', () => {
  it('lists every built-in block, switched on, when nothing is saved', () => {
    expect(formOf(cfg())).toEqual(FORM_BLOCKS.map((id) => ({ kind: 'block', id, on: true })))
  })

  it('keeps saved order and questions, and appends blocks added since', () => {
    const items = formOf(cfg([question, { kind: 'block', id: 'song', on: false }]))
    expect(items[0]).toEqual(question)
    expect(items[1]).toEqual({ kind: 'block', id: 'song', on: false })
    expect(items).toHaveLength(FORM_BLOCKS.length + 1)
    expect(blockOn(cfg([{ kind: 'block', id: 'song', on: false }]), 'song')).toBe(false)
    expect(questionsOf(cfg([question]))).toEqual([question])
  })
})

describe('answerText', () => {
  it('renders yes/no answers with the given words', () => {
    expect(answerText(question, true, 'Yes', 'No')).toBe('Yes')
    expect(answerText(question, false, 'Yes', 'No')).toBe('No')
    expect(answerText(question, undefined, 'Yes', 'No')).toBe('')
  })
})

describe('optionId', () => {
  const q: FormQuestion = { kind: 'question', id: 'q', type: 'choice', label: 'Starter?', options: ['Soup', 'Salad'], optionIds: ['o1', 'o2'], comingOnly: false, tr: { fr: { options: ['Soupe', 'Salade'] } } }

  it('maps an answer stored as a text, in any language, to the id of its option', () => {
    expect(optionId(q, 'o2')).toBe('o2')
    expect(optionId(q, 'Soup')).toBe('o1')
    expect(optionId(q, 'Soupe')).toBe('o1')
    expect(optionId(q, 'Pizza')).toBe('Pizza')
    expect(optionId({ ...q, type: 'yesno' }, true)).toBe(true)
  })

  it('uses the texts as ids for a question saved before options had ids', () => {
    const old = { ...q, optionIds: undefined }
    expect(optionIdsOf(old)).toEqual(['Soup', 'Salad'])
    expect(optionId(old, 'Salade')).toBe('Salad')
    expect(answerText(old, 'Salad', 'yes', 'no')).toBe('Salad')
  })

  it('shows an answer under the current text of its option, and a removed one as it was stored', () => {
    expect(answerText(q, 'o1', 'yes', 'no')).toBe('Soup')
    expect(answerText({ ...q, options: ['Broth', 'Salad'] }, 'o1', 'yes', 'no')).toBe('Broth')
    expect(answerText(q, 'gone', 'yes', 'no')).toBe('gone')
  })
})

describe('withOptions', () => {
  const q: FormQuestion = { kind: 'question', id: 'q', type: 'choice', label: 'Menu', options: ['Meat', 'Fish', 'Veggie'], optionIds: ['a', 'b', 'c'], comingOnly: false, tr: { en: { options: ['M', 'F', 'V'] } } }

  it('keeps the id and the translation of an option whose text is corrected', () => {
    expect(withOptions(q, ['Meat', 'Fishes', 'Veggie'])).toMatchObject({ optionIds: ['a', 'b', 'c'], tr: { en: { options: ['M', 'F', 'V'] } } })
  })

  it('removes an option with its translation instead of shifting the others', () => {
    expect(withOptions(q, ['Meat', 'Veggie'])).toMatchObject({ options: ['Meat', 'Veggie'], optionIds: ['a', 'c'], tr: { en: { options: ['M', 'V'] } } })
    expect(withOptions(q, ['Fish', 'Veggie'])).toMatchObject({ optionIds: ['b', 'c'], tr: { en: { options: ['F', 'V'] } } })
  })

  it('gives a new id and an empty translation to an added option, wherever it is typed', () => {
    const middle = withOptions(q, ['Meat', 'Fish', 'Vegan', 'Veggie'])
    expect(middle.optionIds).toHaveLength(4)
    expect([middle.optionIds![0], middle.optionIds![1], middle.optionIds![3]]).toEqual(['a', 'b', 'c'])
    expect(['a', 'b', 'c']).not.toContain(middle.optionIds![2])
    expect(middle.tr!.en!.options).toEqual(['M', 'F', '', 'V'])
    expect(withOptions(q, ['Meat', 'Fish', 'Veggie', '']).optionIds!.slice(0, 3)).toEqual(['a', 'b', 'c'])
  })

  it('keeps the first half when a line is cut in two, and when two lines are joined', () => {
    expect(withOptions(q, ['Meat', 'Fi', 'sh', 'Veggie']).optionIds!.filter((id) => ['a', 'b', 'c'].includes(id))).toEqual(['a', 'b', 'c'])
    expect(withOptions(q, ['MeatFish', 'Veggie']).optionIds).toEqual(['a', 'c'])
  })

  it('gives its id back to a saved option typed again, whichever half of a cut line it is', () => {
    const typed = withOptions(q, ['Meat', 'VeganFish', 'Veggie'], q)
    expect(typed.optionIds).toEqual(['a', 'b', 'c'])
    const cut = withOptions(typed, ['Meat', 'Vegan', 'Fish', 'Veggie'], q)
    expect([cut.optionIds![0], cut.optionIds![2], cut.optionIds![3]]).toEqual(['a', 'b', 'c'])
    expect(['a', 'b', 'c']).not.toContain(cut.optionIds![1])
    expect(cut.tr!.en!.options).toEqual(['M', '', 'F', 'V'])

    const joined = withOptions(q, ['Meat', 'FishVeggie'], q)
    expect(withOptions(joined, ['Meat', 'Veggie'], q)).toMatchObject({ optionIds: ['a', 'c'], tr: { en: { options: ['M', 'V'] } } })
  })

  it('keeps the id and the translation of a line cut and pasted elsewhere', () => {
    const cut = withOptions(q, ['Meat', 'Veggie'], q)
    expect(withOptions(cut, ['Meat', 'Veggie', 'Fish'], q)).toMatchObject({ optionIds: ['a', 'c', 'b'], tr: { en: { options: ['M', 'V', 'F'] } } })
    expect(withOptions(q, ['Veggie', 'Fish', 'Meat'], q)).toMatchObject({ optionIds: ['c', 'b', 'a'], tr: { en: { options: ['V', 'F', 'M'] } } })
  })

  it('leaves a renamed option its id when no line holds a saved text', () => {
    expect(withOptions(q, ['Meat', 'Fishes', 'Veggie'], q).optionIds).toEqual(['a', 'b', 'c'])
    const twice = { ...q, options: ['Fish', 'Fish', 'Veggie'] }
    expect(withOptions(twice, ['Fish', 'Fish', 'Veggies'], q).optionIds).toEqual(['a', 'b', 'c'])
  })

  it('gives ids to a question that had none', () => {
    const made = withOptions({ ...q, optionIds: undefined }, ['Meat', 'Fish', 'Veggie'])
    expect(new Set(made.optionIds).size).toBe(3)
  })
})

describe('cleanFormQuestion', () => {
  it('drops empty options with their translations, so the rest still line up', () => {
    const q: FormQuestion = { kind: 'question', id: 'q', type: 'choice', label: ' Entrée ', options: ['A', '', ' B', 'C'], comingOnly: false, tr: { en: { label: 'Starter', options: ['a', '', 'b ', 'c'] } } }
    expect(cleanFormQuestion(q)).toMatchObject({ label: 'Entrée', options: ['A', 'B', 'C'], tr: { en: { label: 'Starter', options: ['a', 'b', 'c'] } } })
    expect(cleanFormQuestion({ ...q, optionIds: ['1', '2', '3', '4'] }).optionIds).toEqual(['1', '3', '4'])
  })

  it('keeps no options for a question that is not a choice', () => {
    expect(cleanFormQuestion({ kind: 'question', id: 'q', type: 'text', label: 'Q', options: ['x'], comingOnly: false }).options).toEqual([])
  })
})

describe('previewForm', () => {
  it('cleans questions, leaves out those without a label, and keeps blocks', () => {
    const choice: FormQuestion = { kind: 'question', id: 'q2', type: 'choice', label: ' Menu ', options: ['Fish', ' ', 'Veggie'], comingOnly: true }
    const unnamed: FormQuestion = { ...question, id: 'q3', label: '  ' }
    const block: FormItem = { kind: 'block', id: 'song', on: true }
    const shown = previewForm([block, choice, unnamed])
    expect(shown).toHaveLength(2)
    expect(shown).toMatchObject([block, { ...choice, label: 'Menu', options: ['Fish', 'Veggie'] }])
  })
})

describe('withRetired', () => {
  const saved: FormQuestion = { kind: 'question', id: 'q', type: 'choice', label: 'Menu', options: ['Meat', 'Fish'], optionIds: ['a', 'b'], comingOnly: false }

  it('remembers the text of a removed option, so its answers stay readable', () => {
    const edited = withRetired({ ...saved, options: ['Meat'], optionIds: ['a'] }, saved)
    expect(edited.retired).toEqual({ b: 'Fish' })
    expect(answerText(edited, 'b', 'yes', 'no')).toBe('Fish')
    const later = withRetired({ ...edited, options: ['Meat', 'Veggie'], optionIds: ['a', 'c'], retired: undefined }, edited)
    expect(later.retired).toEqual({ b: 'Fish' })
  })

  it('keeps nothing for a question that lost no option, and forgets an option that came back', () => {
    expect('retired' in withRetired(saved, saved)).toBe(false)
    expect('retired' in withRetired(saved, undefined)).toBe(false)
    expect('retired' in withRetired(saved, { ...saved, options: ['Meat'], optionIds: ['a'], retired: { b: 'Fish' } })).toBe(false)
  })

  it('forgets a removed option that no reply picked', () => {
    const edited = { ...saved, options: ['Meat'], optionIds: ['a'] }
    expect(withRetired(edited, saved, pickedOptions(saved, [{ answers: { q: 'Fish' } }])).retired).toEqual({ b: 'Fish' })
    expect('retired' in withRetired(edited, saved, pickedOptions(saved, [{ answers: { q: 'a' } }, {}]))).toBe(false)
  })

  it('shows a typed answer as typed, even one named like a built-in property', () => {
    const text: FormQuestion = { ...saved, type: 'text', options: [], optionIds: [], retired: { b: 'Fish' } }
    expect(answerText(text, 'constructor', 'yes', 'no')).toBe('constructor')
    expect(answerText(text, 'b', 'yes', 'no')).toBe('b')
    expect(answerText({ ...saved, retired: { b: 'Fish' } }, 'toString', 'yes', 'no')).toBe('toString')
  })
})

describe('removedQuestions', () => {
  const menu: FormQuestion = { kind: 'question', id: 'menu', type: 'choice', label: 'Menu', options: ['Meat', 'Fish'], optionIds: ['a', 'b'], comingOnly: false }
  const brunch: FormQuestion = { kind: 'question', id: 'brunch', type: 'yesno', label: 'Brunch', options: [], comingOnly: false }

  it('keeps the questions taken off the form, now and before, until one comes back', () => {
    const saved = { rsvp: { maybe: true, contact: true, maybeDeadline: '', form: [menu], removedQuestions: [brunch] } }
    expect(removedQuestions([], saved).map((q) => q.id)).toEqual(['brunch', 'menu'])
    expect(removedQuestions([menu], saved).map((q) => q.id)).toEqual(['brunch'])
    expect(removedQuestions([menu, brunch], saved)).toEqual([])
  })

  it('forgets a question no reply answered', () => {
    const saved = { rsvp: { maybe: true, contact: true, maybeDeadline: '', form: [menu, brunch] } }
    expect(removedQuestions([], saved, [{ answers: { menu: 'b' } }, {}]).map((q) => q.id)).toEqual(['menu'])
  })
})

describe('formProblems', () => {
  it('names the field that keeps each question from being saved, and passes blocks and complete questions', () => {
    const items: FormItem[] = [
      { kind: 'block', id: 'song', on: true },
      question,
      { ...question, id: 'q2', label: '   ' },
      { ...question, id: 'q3', type: 'choice', options: ['Friday', ' ', ''] },
      { ...question, id: 'q4', type: 'choice', options: ['Friday', 'Saturday'] },
    ]
    expect(formProblems(items)).toEqual({ q2: 'label', q3: 'options' })
  })
})
