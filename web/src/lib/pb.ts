import PocketBase from 'pocketbase'
import { g, guestLang, uiLang } from '../i18n/index.svelte'
import { route } from './router.svelte'

export const pb = new PocketBase('/')
pb.autoCancellation(false)
// The server writes its error messages in the language this asks for: the guest's own, or the organizer's in the backstage.
pb.beforeSend = (url, options) => {
  const lang = route.parts[0] === 'backstage' ? uiLang() : guestLang()
  options.headers = { ...options.headers, 'Accept-Language': lang }
  return { url, options }
}

export function fileUrl(record: { id: string; collectionId: string }, filename: string, thumb?: string, extra: { token?: string; download?: boolean } = {}): string {
  if (!filename) return ''
  return pb.files.getURL(record, filename, { ...(thumb ? { thumb } : {}), ...extra })
}

export function isOrganizer(): boolean {
  return pb.authStore.isValid && pb.authStore.record?.collectionName === 'organizers'
}

export function errorMessage(err: unknown): string {
  const data = (err as { response?: { data?: Record<string, { message?: string }>; message?: string } })?.response
  const first = data?.data && Object.values(data.data)[0]?.message
  if (first) return first
  if ((err as { status?: number })?.status === 429) return g('error.tooMany')
  return g('error.generic')
}
