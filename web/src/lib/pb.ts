import PocketBase from 'pocketbase'
import { untrack } from 'svelte'
import { gIn, guestLang, uiLang } from '../i18n/index.svelte'
import { route } from './router.svelte'
import { validationKey } from './validation'

export const pb = new PocketBase('/')
pb.autoCancellation(false)
// The server writes its error messages in the language this asks for: the guest's own, or the organizer's in the backstage.
// Untracked: the SDK calls this synchronously, so an effect that sends a request would otherwise reload whenever the
// language or the site changes, and overwrite what the reader was editing.
pb.beforeSend = (url, options) =>
  untrack(() => {
    const lang = route.parts[0] === 'backstage' ? uiLang() : guestLang()
    options.headers = { ...options.headers, 'Accept-Language': lang }
    return { url, options }
  })

export function fileUrl(record: { id: string; collectionId: string }, filename: string, thumb?: string, extra: { token?: string; download?: boolean } = {}): string {
  if (!filename) return ''
  return pb.files.getURL(record, filename, { ...(thumb ? { thumb } : {}), ...extra })
}

export function isOrganizer(): boolean {
  return pb.authStore.isValid && pb.authStore.record?.collectionName === 'organizers'
}

/** The first field error: the server's own text when it wrote it for this reader, a translated one otherwise. */
export function errorMessage(err: unknown): string {
  const body = (err as { response?: { data?: Record<string, { code?: string; message?: string }> } })?.response
  const first = body?.data ? Object.values(body.data)[0] : undefined
  const lang = route.parts[0] === 'backstage' ? uiLang() : guestLang()
  if (first?.code?.startsWith('validation_')) return gIn(lang, validationKey(first.code))
  if (first?.message) return first.message
  return gIn(lang, (err as { status?: number })?.status === 429 ? 'error.tooMany' : 'error.generic')
}
