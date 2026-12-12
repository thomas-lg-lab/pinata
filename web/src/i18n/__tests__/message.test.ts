import { describe, expect, it } from 'vitest'
import { message } from '../message'

const table = {
  hello: 'Hello {name}',
  count: (v: Record<string, string | number>) => `${v.n} guests`,
}

describe('message', () => {
  it('fills the variables of a text', () => {
    expect(message(table, 'hello', { name: 'Sam' })).toBe('Hello Sam')
  })

  it('leaves a variable it was not given', () => {
    expect(message(table, 'hello')).toBe('Hello {name}')
  })

  it('calls a function message with the variables', () => {
    expect(message(table, 'count', { n: 3 })).toBe('3 guests')
  })

  it('answers the key for an unknown one', () => {
    expect(message(table, 'missing')).toBe('missing')
  })

  it.each(['constructor', 'toString', '__proto__', 'hasOwnProperty'])('never calls an inherited %s', (key) => {
    expect(message(table, key)).toBe(key)
  })

  it('does not fill a variable from an inherited property', () => {
    expect(message({ t: '{constructor}' }, 't')).toBe('{constructor}')
  })
})
