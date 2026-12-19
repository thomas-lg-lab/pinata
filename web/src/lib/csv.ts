import type { Locale } from '../i18n/locales'

/**
 * Text a spreadsheet will not run as a formula. A cell made only of digits, spaces, brackets and dots stays as typed
 * (+33 6…, -, -3): a spreadsheet can only do arithmetic with it. Anything else starting like a formula, leading spaces
 * included, is neutralised.
 */
export function formulaSafe(text: string): string {
  const plain = /^[+-]?[\d\s().]*$/.test(text)
  return !plain && /^\s*[=+\-@\t\r]/.test(text) ? "'" + text : text
}

export function csvCell(v: string | number | boolean): string {
  const safe = formulaSafe(String(v ?? ''))
  return /[";\r\n,]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe
}

/**
 * Excel splits a CSV on the list separator of the computer's region, and reads it as UTF-8 only after a byte order
 * mark: a semicolon where the decimal mark is a comma, as in French, and a comma in English. The organizer's language
 * stands in for their region. No `sep=` line: Excel then ignores the byte order mark and garbles every accent.
 */
const SEPARATOR: Record<Locale, string> = { fr: ';', en: ',' }

export function toCsv(rows: (string | number | boolean)[][], lang: Locale): string {
  return '\ufeff' + rows.map((r) => r.map(csvCell).join(SEPARATOR[lang])).join('\r\n')
}

/** `replies-zoé30.csv`: the name keeps its accents and letters of any script, as file names may. */
export function csvFileName(prefix: string, name: string, lang: Locale): string {
  const slug = name
    .normalize('NFC')
    .toLocaleLowerCase(lang)
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
  return `${slug ? `${prefix}-${slug}` : prefix}.csv`
}

export function downloadCsv(filename: string, rows: (string | number | boolean)[][], lang: Locale): void {
  const url = URL.createObjectURL(new Blob([toCsv(rows, lang)], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
