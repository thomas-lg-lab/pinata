import { describe, expect, it } from 'vitest'
import { FORM_BLOCKS, answerText, blockOn, formOf, mainOption, questionsOf } from '../rsvpForm'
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

describe('mainOption', () => {
  const q = { kind: 'question' as const, id: 'q', type: 'choice' as const, label: 'Starter?', options: ['Soup', 'Salad'], comingOnly: false, tr: { fr: { options: ['Soupe', 'Salade'] } } }

  it('maps an option saved in another language to the main one at the same index', () => {
    expect(mainOption(q, 'Soupe')).toBe('Soup')
    expect(mainOption(q, 'Salad')).toBe('Salad')
    expect(mainOption(q, 'Pizza')).toBe('Pizza')
    expect(mainOption({ ...q, type: 'yesno' }, true)).toBe(true)
  })
})
