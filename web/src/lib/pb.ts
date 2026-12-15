import PocketBase from 'pocketbase'
import { gIn, guestLang, uiLang } from '../i18n/index.svelte'
import { route } from './router.svelte'

export const pb = new PocketBase('/')
pb.autoCancellation(false)
// The server writes its error messages in the language this asks for: the guest's own, or the organizer's in the backstage.
pb.beforeSend = (url, options) => {
  const lang = route.parts[0] === 'backstage' ? uiLang() : guestLang()
  options.headers = { ...options.headers, 'Accept-Language': lang }
  return { url, options }
}

export function fileUrl(record: { id: string; collectionId: string }, filename: string, thumb?: string): string {
  if (!filename) return ''
  return pb.files.getURL(record, filename, thumb ? { thumb } : undefined)
}

export function isOrganizer(): boolean {
  return pb.authStore.isValid && pb.authStore.record?.collectionName === 'organizers'
}

/**
 * The first field error, when the server wrote it for this reader. PocketBase's own field errors (codes starting with
 * `validation_`) are in English whatever the language, so they get the translated generic message instead.
 */
export function errorMessage(err: unknown): string {
  const body = (err as { response?: { data?: Record<string, { code?: string; message?: string }> } })?.response
  const first = body?.data ? Object.values(body.data)[0] : undefined
  if (first?.message && !first.code?.startsWith('validation_')) return first.message
  const lang = route.parts[0] === 'backstage' ? uiLang() : guestLang()
  return gIn(lang, (err as { status?: number })?.status === 429 ? 'error.tooMany' : 'error.generic')
}
