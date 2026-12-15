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
