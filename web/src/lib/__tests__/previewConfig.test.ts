import { describe, expect, it } from 'vitest'
import { mergePreviewConfig } from '../previewConfig'
import type { SiteConfig } from '../types'

const saved = () => ({ venueName: 'Barn', pages: { gallery: true, photoUpload: true }, texts: {} }) as unknown as SiteConfig

describe('mergePreviewConfig', () => {
  it('replaces the keys the backstage sends and keeps the others', () => {
    const config = saved()
    mergePreviewConfig(config, { venueName: 'Garden', texts: { fr: { welcome: 'Salut' } } } as Partial<SiteConfig>)
    expect(config.venueName).toBe('Garden')
    expect(config.texts).toEqual({ fr: { welcome: 'Salut' } })
    expect(config.pages).toEqual({ gallery: true, photoUpload: true })
  })

  it('keeps the saved value when a key is undefined, and applies empty ones', () => {
    const config = saved()
    mergePreviewConfig(config, { pages: undefined, venueName: '' })
    expect(config.pages).toEqual({ gallery: true, photoUpload: true })
    expect(config.venueName).toBe('')
  })
})
