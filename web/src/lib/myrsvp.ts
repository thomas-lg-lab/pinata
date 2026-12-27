const KEY = 'party.rsvp'

/** Stands for a reply on the confirmation organizers preview, which has none behind it. */
export const PREVIEW_TOKEN = 'preview'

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
