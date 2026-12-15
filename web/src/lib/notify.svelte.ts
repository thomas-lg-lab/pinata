export const notice = $state<{ text: string; kind: 'ok' | 'error'; n: number; flash: boolean }>({ text: '', kind: 'ok', n: 0, flash: false })

/** Shown at the bottom of the screen, so a save is confirmed even when the page is scrolled far from its button. */
export function notify(text: string, kind: 'ok' | 'error' = 'ok'): void {
  const n = ++notice.n
  notice.text = text
  notice.kind = kind
  notice.flash = kind === 'ok'
  setTimeout(() => {
    if (notice.n !== n) return
    notice.text = ''
    notice.flash = false
  }, kind === 'ok' ? 2600 : 6000)
}
