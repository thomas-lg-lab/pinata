import { describe, expect, it } from 'vitest'
import { csvCell, toCsv } from '../csv'

describe('csvCell', () => {
  it('keeps phone numbers and plain values as typed', () => {
    expect(csvCell('+33 6 12 34 56 78')).toBe('+33 6 12 34 56 78')
    expect(csvCell('-')).toBe('-')
    expect(csvCell('-3')).toBe('-3')
    expect(csvCell(42)).toBe('42')
    expect(csvCell(true)).toBe('true')
  })

  it('neutralises what a spreadsheet would run as a formula', () => {
    expect(csvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)")
    expect(csvCell('@cmd')).toBe("'@cmd")
    expect(csvCell('+HYPERLINK("x")')).toBe('"\'+HYPERLINK(""x"")"')
    expect(csvCell('-cmd')).toBe("'-cmd")
  })

  it('quotes separators, quotes and line breaks', () => {
    expect(csvCell('a;b')).toBe('"a;b"')
    expect(csvCell('say "hi"')).toBe('"say ""hi"""')
    expect(csvCell('two\nlines')).toBe('"two\nlines"')
  })
})

describe('toCsv', () => {
  it('starts with a BOM and joins rows with CRLF', () => {
    expect(toCsv([['a', 'b'], [1, 2]])).toBe('﻿a;b\r\n1;2')
  })
})
