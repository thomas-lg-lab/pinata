import { describe, expect, it } from 'vitest'
import { FORM_BLOCKS, answerText, blockOn, cleanFormQuestion, formOf, optionId, optionIdsOf, previewForm, questionsOf, withOptions } from '../rsvpForm'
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
