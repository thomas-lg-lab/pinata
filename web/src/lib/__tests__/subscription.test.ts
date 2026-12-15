import { describe, expect, it, vi } from 'vitest'
import { trackSubscription } from '../subscription'

const deferred = () => {
  let resolve!: (u: () => void) => void
  let reject!: (e: Error) => void
  const promise = new Promise<() => void>((ok, ko) => ((resolve = ok), (reject = ko)))
  return { promise, resolve, reject }
}
const flush = () => new Promise((r) => setTimeout(r))

describe('trackSubscription', () => {
  it('closes a subscription that resolves after close', async () => {
    const d = deferred()
    const unsubscribe = vi.fn()
    trackSubscription(d.promise, () => {}).close()
    d.resolve(unsubscribe)
    await flush()
    expect(unsubscribe).toHaveBeenCalledOnce()
  })

  it('closes a subscription that resolved before close', async () => {
    const d = deferred()
    const unsubscribe = vi.fn()
    const tracked = trackSubscription(d.promise, () => {})
    d.resolve(unsubscribe)
    await flush()
    expect(unsubscribe).not.toHaveBeenCalled()
    tracked.close()
    expect(unsubscribe).toHaveBeenCalledOnce()
  })

  it('reports a failure, unless the component is already gone', async () => {
    const live = deferred()
    const onFail = vi.fn()
    trackSubscription(live.promise, onFail)
    live.reject(new Error('no SSE'))
    await flush()
    expect(onFail).toHaveBeenCalledOnce()
    const gone = deferred()
    const late = vi.fn()
    trackSubscription(gone.promise, late).close()
    gone.reject(new Error('no SSE'))
    await flush()
    expect(late).not.toHaveBeenCalled()
  })
})
