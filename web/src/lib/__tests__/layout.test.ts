import { describe, expect, it } from 'vitest'
import { LAYOUT_DEFAULTS, LAYOUT_PAGES, blockKey, isShown, layoutOf, playableGames, tabShown, visibleBlocks } from '../layout'
import { admin as en } from '../../i18n/en/admin'
import { admin as fr } from '../../i18n/fr/admin'
import type { SiteConfig } from '../types'

const withLayout = (layout: SiteConfig['layout']) => ({ layout }) as SiteConfig

describe('layoutOf', () => {
  it('uses the default order when nothing is saved', () => {
    expect(layoutOf(null, 'home').map((b) => b.id)).toEqual(LAYOUT_DEFAULTS.home)
  })

  it('keeps the saved order, drops unknown blocks and adds new ones', () => {
    const blocks = layoutOf(withLayout({ infos: [{ id: 'contacts', show: true }, { id: 'gone', show: true }, { id: 'when', show: false }] }), 'infos')
    expect(blocks.filter((b) => b.id === 'contacts' || b.id === 'when')).toEqual([{ id: 'contacts', show: true }, { id: 'when', show: false }])
    expect(blocks.map((b) => b.id)).not.toContain('gone')
    expect(blocks).toHaveLength(LAYOUT_DEFAULTS.infos.length)
  })

  it('never hides a locked block', () => {
    expect(visibleBlocks(withLayout({ home: [{ id: 'intro', show: false }] }), 'home')).toContain('intro')
  })
})

describe('blocks added since a layout was saved', () => {
  const saved = (home: SiteConfig['layout']['home'], jokes = { headRain: true, warning: true }) => ({ layout: { home }, jokes }) as SiteConfig

  it('puts a new block back next to its neighbours, not at the bottom', () => {
    const ids = layoutOf(saved([{ id: 'footer', show: true }, { id: 'intro', show: true }]), 'home').map((b) => b.id)
    expect(ids.indexOf('warning')).toBe(ids.indexOf('game') + 1)
  })

  it('keeps the warning as guests saw it: inside a shown footer, and only if its old switch was on', () => {
    expect(isShown(saved([{ id: 'footer', show: true }]), 'home', 'warning')).toBe(true)
    expect(isShown(saved([{ id: 'footer', show: false }]), 'home', 'warning')).toBe(false)
    expect(isShown(saved([{ id: 'footer', show: true }], { headRain: true, warning: false }), 'home', 'warning')).toBe(false)
    expect(isShown(saved([], { headRain: true, warning: false }), 'home', 'warning')).toBe(false)
  })

  it('shows every block of a page that was never saved', () => {
    expect(visibleBlocks(null, 'home')).toEqual(LAYOUT_DEFAULTS.home)
  })
})

describe('guest tabs', () => {
  const games = { bonk: false, catch: false, memory: false, quiz: true, dressUp: false }
  const base = { games, quiz: [], pages: { gallery: true, photoUpload: true } } as unknown as SiteConfig

  it('hides Games when no game can be played, an empty quiz included', () => {
    expect(playableGames(base)).toEqual([])
    expect(tabShown(base, 'games')).toBe(false)
    expect(tabShown({ ...base, games: { ...games, memory: true } }, 'games')).toBe(true)
  })

  it('follows the gallery switch', () => {
    expect(tabShown(base, 'gallery')).toBe(true)
    expect(tabShown({ ...base, pages: { gallery: false, photoUpload: true } }, 'gallery')).toBe(false)
  })
})

describe('blockKey', () => {
  it('names every block the backstage can list, in each language', () => {
    for (const page of LAYOUT_PAGES) {
      for (const id of LAYOUT_DEFAULTS[page]) {
        expect(Object.hasOwn(en, blockKey(page, id)), `en ${page}.${id}`).toBe(true)
        expect(Object.hasOwn(fr, blockKey(page, id)), `fr ${page}.${id}`).toBe(true)
      }
    }
  })
})
