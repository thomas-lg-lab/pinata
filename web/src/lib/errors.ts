import { gIn, pageLang } from '../i18n/index.svelte'
import { validationKey } from './validation'

/** The first field error: the server's own text when it wrote it for this reader, a translated one otherwise. */
export function errorMessage(err: unknown): string {
  const body = (err as { response?: { data?: Record<string, { code?: string; message?: string }> } })?.response
  const first = body?.data ? Object.values(body.data)[0] : undefined
  const lang = pageLang()
  if (first?.code?.startsWith('validation_')) return gIn(lang, validationKey(first.code))
  if (first?.message) return first.message
  return gIn(lang, (err as { status?: number })?.status === 429 ? 'error.tooMany' : 'error.generic')
}
