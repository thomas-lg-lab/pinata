import { describe, expect, it } from 'vitest'
import { saveFrom } from '../save'

describe('saveFrom', () => {
  it('keeps the state from before the save, so an edit made during it stays unsaved', async () => {
    let state = 'before'
    const baseline = await saveFrom(state, async () => {
      state = 'typed during the save'
    })
    expect(baseline).toBe('before')
    expect(baseline).not.toBe(state)
  })

  it('lets a failed save throw, leaving the caller\'s baseline as it was', async () => {
    await expect(saveFrom('x', () => Promise.reject(new Error('offline')))).rejects.toThrow('offline')
  })
})
