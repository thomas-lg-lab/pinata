import { describe, expect, it } from 'vitest'
import { LAYOUT_DEFAULTS, layoutOf, visibleBlocks } from '../layout'
import type { SiteConfig } from '../types'

const withLayout = (layout: SiteConfig['layout']) => ({ layout }) as SiteConfig

describe('layoutOf', () => {
  it('uses the default order when nothing is saved', () => {
    expect(layoutOf(null, 'home').map((b) => b.id)).toEqual(LAYOUT_DEFAULTS.home)
  })

  it('keeps the saved order, drops unknown blocks and appends new ones', () => {
    const blocks = layoutOf(withLayout({ infos: [{ id: 'contacts', show: true }, { id: 'gone', show: true }, { id: 'when', show: false }] }), 'infos')
    expect(blocks.slice(0, 2)).toEqual([{ id: 'contacts', show: true }, { id: 'when', show: false }])
    expect(blocks.map((b) => b.id)).not.toContain('gone')
    expect(blocks).toHaveLength(LAYOUT_DEFAULTS.infos.length)
  })

  it('never hides a locked block', () => {
    expect(visibleBlocks(withLayout({ home: [{ id: 'intro', show: false }] }), 'home')).toContain('intro')
  })
})
