import { describe, expect, it } from 'vitest'
import { swap } from '../swap'

describe('swap', () => {
  it('swaps an item with its neighbour, either way', () => {
    const list = ['a', 'b', 'c']
    expect(swap(list, 0, 1)).toBe(true)
    expect(list).toEqual(['b', 'a', 'c'])
    expect(swap(list, 2, -1)).toBe(true)
    expect(list).toEqual(['b', 'c', 'a'])
  })

  it('moves nothing past either end', () => {
    const list = ['a', 'b']
    expect(swap(list, 0, -1)).toBe(false)
    expect(swap(list, 1, 1)).toBe(false)
    expect(list).toEqual(['a', 'b'])
  })
})
