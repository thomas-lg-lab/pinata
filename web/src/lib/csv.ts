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

/** Semicolon-separated with a BOM, which is what Excel expects for UTF-8 in French locales. */
export function toCsv(rows: (string | number | boolean)[][]): string {
  return '\ufeff' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n')
}

export function downloadCsv(filename: string, rows: (string | number | boolean)[][]): void {
  const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
