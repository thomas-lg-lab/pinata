import { a } from '../i18n/index.svelte'
import { notify } from './notify.svelte'

/** False, after telling the organizer, when the browser refuses: it only offers the clipboard on https or localhost. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    notify(a('common.copyFailed'), 'error')
    return false
  }
}
