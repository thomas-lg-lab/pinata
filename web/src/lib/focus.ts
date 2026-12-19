let pressed: EventTarget | null = null
let moved = false

export function trackPresses(): void {
  document.addEventListener('click', (e) => (pressed = e.target), true)
  // A new page puts focus on its heading (App.svelte): what it mounts must not take it back.
  window.addEventListener('hashchange', () => {
    pressed = null
    moved = true
  })
}

/** Whether the reader has gone from one page to another: the page first opened keeps the browser's start position. */
export function pageChanged(): boolean {
  return moved
}

export function focusLost(): boolean {
  return !document.activeElement || document.activeElement === document.body
}

/**
 * For what replaces the control that was just pressed (Start becoming Stop, an answer giving way to Next). Pressing
 * removes or disables that control, the browser drops focus on the body, and a keyboard user starts again from the top
 * of the page: the replacement takes focus instead. It leaves focus alone in every other case.
 */
export function takeFocus(element: HTMLElement): void {
  const gone = pressed instanceof HTMLElement && (!pressed.isConnected || pressed.matches(':disabled'))
  if (gone && focusLost()) element.focus()
}
