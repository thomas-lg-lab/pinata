import { describe, expect, it } from 'vitest'
import { httpUrl } from '../url'

describe('httpUrl', () => {
  it('keeps web links', () => {
    expect(httpUrl(' https://maps.example.com/?q=a b ')).toBe('https://maps.example.com/?q=a%20b')
    expect(httpUrl('http://example.com')).toBe('http://example.com/')
  })

  it('drops anything else', () => {
    expect(httpUrl('javascript:alert(1)')).toBe('')
    expect(httpUrl('data:text/html,x')).toBe('')
    expect(httpUrl('maps.example.com')).toBe('')
    expect(httpUrl(undefined)).toBe('')
  })
})
