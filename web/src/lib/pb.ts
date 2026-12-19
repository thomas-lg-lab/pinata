import PocketBase from 'pocketbase'
import { untrack } from 'svelte'
import type { Locale } from '../i18n/locales'

export const pb = new PocketBase('/')
pb.autoCancellation(false)

let readerLang: () => Locale = () => 'fr'

/**
 * The server writes its error messages in the language this asks for: the guest's own, or the organizer's in the
 * backstage. Untracked: the SDK calls this synchronously, so an effect that sends a request would otherwise reload
 * whenever the language or the site changes, and overwrite what the reader was editing.
 */
export function sendLanguage(lang: () => Locale): void {
  readerLang = () => untrack(lang)
  pb.beforeSend = (url, options) => {
    options.headers = { ...options.headers, 'Accept-Language': readerLang() }
    return { url, options }
  }
}

/** The language the server answers in. */
export function requestLang(): Locale {
  return readerLang()
}

export function fileUrl(record: { id: string; collectionId: string }, filename: string, thumb?: string, extra: { token?: string; download?: boolean } = {}): string {
  if (!filename) return ''
  return pb.files.getURL(record, filename, { ...(thumb ? { thumb } : {}), ...extra })
}

export function isOrganizer(): boolean {
  return pb.authStore.isValid && pb.authStore.record?.collectionName === 'organizers'
}
