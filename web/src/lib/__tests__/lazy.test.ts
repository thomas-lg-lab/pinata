import { beforeEach, describe, expect, it, vi } from 'vitest'
import { loadOnce } from '../lazy'

const store = new Map<string, string>()
const reload = vi.fn()

beforeEach(() => {
  store.clear()
  reload.mockReset()
  vi.stubGlobal('sessionStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) })
  vi.stubGlobal('location', { reload })
})

describe('loadOnce', () => {
  it('returns the module and clears an earlier reload mark', async () => {
    store.set('pinata-chunk-reload', '1')
    await expect(loadOnce(async () => 'module')).resolves.toBe('module')
    expect(store.size).toBe(0)
    expect(reload).not.toHaveBeenCalled()
  })

  it('reloads once when the file is gone, then lets the next failure through', async () => {
    const missing = () => Promise.reject(new TypeError('Failed to fetch dynamically imported module'))
    void loadOnce(missing)
    await new Promise((r) => setTimeout(r, 0))
    expect(reload).toHaveBeenCalledTimes(1)
    await expect(loadOnce(missing)).rejects.toThrow('Failed to fetch')
    expect(reload).toHaveBeenCalledTimes(1)
  })
})
