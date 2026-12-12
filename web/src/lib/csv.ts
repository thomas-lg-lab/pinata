export function csvCell(v: string | number | boolean): string {
  const s = String(v ?? '')
  // Phone numbers like +33… and plain dashes stay as typed; only what a spreadsheet would run as a formula is neutralised.
  const safe = /^[=@\t\r]|^[+-](?![\d\s(]|$)/.test(s) ? "'" + s : s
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
