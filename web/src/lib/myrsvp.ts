const KEY = 'party.rsvp'

/** Stand for a reply on the confirmations organizers preview, which have none behind them. */
export const PREVIEW_TOKEN = 'preview'
export const PREVIEW_NO_TOKEN = 'preview-no'

export function isPreviewToken(token: string): boolean {
  return token === PREVIEW_TOKEN || token === PREVIEW_NO_TOKEN
}

export function savedToken(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

export function clearToken(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* private mode: nothing was stored */
  }
}

export function saveToken(token: string): void {
  try {
    localStorage.setItem(KEY, token)
  } catch {
    /* private mode: the link shown after the answer still works */
  }
}
