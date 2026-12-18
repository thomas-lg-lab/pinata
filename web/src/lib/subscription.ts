/**
 * Closes a realtime subscription even when it resolves after its component is gone, and reports a failure instead of
 * leaving a list that silently stops updating.
 */
export function trackSubscription(subscription: Promise<() => unknown>, onFail: () => void): { close: () => void } {
  let closed = false
  let unsubscribe: (() => unknown) | undefined
  subscription.then(
    (u) => {
      if (closed) void u()
      else unsubscribe = u
    },
    () => {
      if (!closed) onFail()
    },
  )
  return {
    close: () => {
      closed = true
      void unsubscribe?.()
    },
  }
}

/**
 * Calls `reload` when the page may have missed realtime events: the SDK reconnects by itself after a sleep or a lost
 * network, but the events sent meanwhile are not replayed. Returns what stops listening.
 */
export function onReturn(reload: () => void): () => void {
  const seen = () => {
    if (document.visibilityState === 'visible') reload()
  }
  document.addEventListener('visibilitychange', seen)
  window.addEventListener('online', reload)
  return () => {
    document.removeEventListener('visibilitychange', seen)
    window.removeEventListener('online', reload)
  }
}
