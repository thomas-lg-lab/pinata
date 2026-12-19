const sources = new Map<() => boolean, () => string>()

/** Call from a component's setup: the check stays registered while the component is mounted. */
export function guardUnsaved(isDirty: () => boolean, question: () => string): void {
  $effect(() => {
    sources.set(isDirty, question)
    return () => {
      sources.delete(isDirty)
    }
  })
}

export function hasUnsaved(): boolean {
  for (const isDirty of sources.keys()) if (isDirty()) return true
  return false
}

export function confirmLeave(): boolean {
  for (const [isDirty, question] of sources) if (isDirty()) return confirm(question())
  return true
}

export function warnBeforeUnload(): void {
  window.addEventListener('beforeunload', (e) => {
    if (hasUnsaved()) e.preventDefault()
  })
}
