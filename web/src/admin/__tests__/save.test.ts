import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { notify } = vi.hoisted(() => ({ notify: vi.fn<(text: string, kind?: 'ok' | 'error') => void>() }))
vi.mock('../../lib/notify.svelte', () => ({ notify }))
vi.mock('../../lib/errors', () => ({ errorMessage: (err: unknown) => (err as Error).message }))
vi.mock('../../i18n/index.svelte', () => ({ a: (key: string) => key }))

const { useSave } = await import('../save.svelte')

beforeEach(() => {
  notify.mockClear()
  vi.useFakeTimers()
})
afterEach(() => vi.useRealTimers())

describe('useSave', () => {
  it('confirms with the usual message, or the one the action returns', async () => {
    const save = useSave()
    await save.run(async () => {})
    expect(notify).toHaveBeenLastCalledWith('common.saved')
    await save.run(async () => 'eras.saved')
    expect(notify).toHaveBeenLastCalledWith('eras.saved')
  })

  it('says Saved for a moment, and a second save keeps it for its own full moment', async () => {
    const save = useSave()
    await save.run(async () => {})
    expect(save.saved).toBe(true)
    vi.advanceTimersByTime(2000)
    await save.run(async () => {})
    vi.advanceTimersByTime(1000)
    expect(save.saved).toBe(true)
    vi.advanceTimersByTime(1600)
    expect(save.saved).toBe(false)
  })

  it('ignores a click while a save is in flight', async () => {
    const save = useSave()
    let finish = () => {}
    const action = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)))
    const first = save.run(action)
    expect(save.saving).toBe(true)
    await save.run(action)
    expect(action).toHaveBeenCalledTimes(1)
    finish()
    await first
    expect(save.saving).toBe(false)
  })

  it('shows a failure, and clears it on the next save', async () => {
    const save = useSave()
    await save.run(async () => {
      throw new Error('offline')
    })
    expect(save.error).toBe('offline')
    expect(save.saved).toBe(false)
    expect(save.saving).toBe(false)
    expect(notify).toHaveBeenLastCalledWith('offline', 'error')
    await save.run(async () => {})
    expect(save.error).toBe('')
  })

  it('stops saying Saved when the next click is refused', async () => {
    const save = useSave()
    await save.run(async () => {})
    save.refuse('eras.titleRequired')
    expect(save.saved).toBe(false)
    expect(save.error).toBe('eras.titleRequired')
    expect(notify).toHaveBeenLastCalledWith('eras.titleRequired', 'error')
  })
})
