import { errorMessage } from '../lib/pb'
import { notify } from '../lib/notify.svelte'
import { a } from '../i18n/index.svelte'

export interface Save {
  readonly saving: boolean
  /** True for a moment after this save succeeded: another tab's or an upload's success must not make this button say "Saved". */
  readonly saved: boolean
  error: string
  /** Runs `action`, which throws on failure and may return the confirmation to show instead of the usual one. */
  run(action: () => Promise<string | void>): Promise<void>
  /** Refuses before anything is sent, with the reason shown like a failed save. */
  refuse(reason: string): void
}

export function useSave(): Save {
  const state = $state({ saving: false, saved: false, error: '' })
  let last = 0
  const refuse = (reason: string) => {
    state.error = reason
    notify(reason, 'error')
  }
  return {
    get saving() { return state.saving },
    get saved() { return state.saved },
    get error() { return state.error },
    set error(text) { state.error = text },
    refuse,
    async run(action) {
      if (state.saving) return
      state.saving = true
      state.saved = false
      state.error = ''
      try {
        notify((await action()) || a('common.saved'))
        const n = ++last
        state.saved = true
        setTimeout(() => {
          if (last === n) state.saved = false
        }, 2600)
      } catch (err) {
        refuse(errorMessage(err))
      } finally {
        state.saving = false
      }
    },
  }
}
