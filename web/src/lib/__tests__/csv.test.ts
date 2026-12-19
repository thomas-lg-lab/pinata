import { describe, expect, it } from 'vitest'
import { csvCell, csvFileName, formulaSafe, toCsv } from '../csv'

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

  it('neutralises formulas that start with a digit, a bracket or spaces', () => {
    expect(csvCell("-2+3+cmd|' /C calc'!A0")).toBe("'-2+3+cmd|' /C calc'!A0")
    expect(csvCell('+1+HYPERLINK("https://x.example","ok")')).toBe('"\'+1+HYPERLINK(""https://x.example"",""ok"")"')
    expect(csvCell('-(1+1)')).toBe("'-(1+1)")
    expect(csvCell(' =1+1')).toBe("' =1+1")
    expect(csvCell('\t=1')).toBe("'\t=1")
    expect(csvCell('+(33) 6 12 34 56 78')).toBe('+(33) 6 12 34 56 78')
  })

  it('quotes separators, quotes and line breaks', () => {
    expect(csvCell('a;b')).toBe('"a;b"')
    expect(csvCell('say "hi"')).toBe('"say ""hi"""')
    expect(csvCell('two\nlines')).toBe('"two\nlines"')
  })
})

describe('toCsv', () => {
  const bytes = (text: string) => [...new TextEncoder().encode(text)]
  const rows = [['Prénom', 'Réponse', 'Répondu le'], ['Zoé', 'Oui', '19/12/2026 14:30'], ['Inès; Léo', 'Non, hélas', '']]

  it('separates French cells with semicolons, as a French Excel splits them, after a UTF-8 byte order mark', () => {
    const csv = toCsv(rows, 'fr')
    expect(bytes(csv).slice(0, 3)).toEqual([0xef, 0xbb, 0xbf])
    expect(bytes(csv).slice(3)).toEqual(bytes('Prénom;Réponse;Répondu le\r\nZoé;Oui;19/12/2026 14:30\r\n"Inès; Léo";"Non, hélas";'))
  })

  it('separates English cells with commas, after the same byte order mark', () => {
    const csv = toCsv(rows, 'en')
    expect(bytes(csv).slice(0, 3)).toEqual([0xef, 0xbb, 0xbf])
    expect(csv.slice(1)).toBe('Prénom,Réponse,Répondu le\r\nZoé,Oui,19/12/2026 14:30\r\n"Inès; Léo","Non, hélas",')
  })

  it('keeps the formula protection in the file', () => {
    expect(toCsv([['=1+1', '-M-']], 'fr')).toBe("\ufeff'=1+1;'-M-")
  })
})

describe('csvFileName', () => {
  it('keeps the accents and the letters of any script of the name', () => {
    expect(csvFileName('réponses', 'Zoé30', 'fr')).toBe('réponses-zoé30.csv')
    expect(csvFileName('replies', 'Ève & Noé 40', 'en')).toBe('replies-ève-noé-40.csv')
    expect(csvFileName('replies', '美咲30', 'en')).toBe('replies-美咲30.csv')
  })

  it('falls back to the prefix alone when nothing of the name is left', () => {
    expect(csvFileName('replies', ' !? ', 'en')).toBe('replies.csv')
  })
})

describe('formulaSafe', () => {
  it('neutralises a line a spreadsheet would run, without quoting it as a CSV cell would', () => {
    expect(formulaSafe('=HYPERLINK("http://x", "song")')).toBe('\'=HYPERLINK("http://x", "song")')
    expect(formulaSafe('Daft Punk – One More Time, live')).toBe('Daft Punk – One More Time, live')
    expect(formulaSafe('+33 6 12 34 56 78')).toBe('+33 6 12 34 56 78')
  })
})
