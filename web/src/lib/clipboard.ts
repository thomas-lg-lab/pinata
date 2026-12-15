import { a } from '../i18n/index.svelte'
import { notify } from './notify.svelte'

/** False, after telling the organizer, when the browser refuses. Over plain http it never offers the clipboard. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    notify(a(window.isSecureContext ? 'common.copyFailed' : 'common.copyNeedsHttps'), 'error')
    return false
  }
}
