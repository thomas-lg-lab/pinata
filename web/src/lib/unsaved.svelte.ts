import { a } from '../i18n/index.svelte'

const sources = new Set<() => boolean>()

/** Call from a component's setup: the check stays registered while the component is mounted. */
export function guardUnsaved(isDirty: () => boolean): void {
  $effect(() => {
    sources.add(isDirty)
    return () => {
      sources.delete(isDirty)
    }
  })
}

export function hasUnsaved(): boolean {
  for (const isDirty of sources) if (isDirty()) return true
  return false
}

export function confirmLeave(): boolean {
  return !hasUnsaved() || confirm(a('common.unsavedLeave'))
}

window.addEventListener('beforeunload', (e) => {
  if (hasUnsaved()) e.preventDefault()
})
