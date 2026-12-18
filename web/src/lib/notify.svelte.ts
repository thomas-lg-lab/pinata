export const notice = $state<{ text: string; kind: 'ok' | 'error'; n: number }>({ text: '', kind: 'ok', n: 0 })

/** Shown at the bottom of the screen, so a save is confirmed even when the page is scrolled far from its button. */
export function notify(text: string, kind: 'ok' | 'error' = 'ok'): void {
  const n = ++notice.n
  notice.text = text
  notice.kind = kind
  setTimeout(() => {
    if (notice.n !== n) return
    notice.text = ''
  }, kind === 'ok' ? 2600 : 6000)
}
