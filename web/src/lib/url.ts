/** The address if it is a web link, otherwise '' (so a typed `javascript:` link never reaches a guest). */
export function httpUrl(value: string | undefined): string {
  const s = (value ?? '').trim()
  try {
    const url = new URL(s)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : ''
  } catch {
    return ''
  }
}
