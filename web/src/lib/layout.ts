import { playableQuiz } from './quiz'
import type { LayoutBlock, LayoutPage, SiteConfig } from './types'

export const LAYOUT_DEFAULTS: Record<LayoutPage, string[]> = {
  home: ['intro', 'hero', 'countdown', 'rsvp', 'essentials', 'game', 'warning', 'footer'],
  infos: ['when', 'where', 'dressCode', 'program', 'goodToKnow', 'contacts', 'rsvp'],
}

/** Blocks a page cannot do without, so it never ends up empty or without its title. */
export const LOCKED: Partial<Record<LayoutPage, string[]>> = { home: ['intro'] }

/**
 * Whether a block missing from the saved layout starts shown. The warning used to be part of the footer
 * and had its own switch in Games: a layout saved before it became a block keeps what guests saw.
 */
function shownWhenNew(config: SiteConfig | null | undefined, page: LayoutPage, id: string, saved: LayoutBlock[]): boolean {
  if (page === 'home' && id === 'warning' && saved.length) {
    const footer = saved.find((b) => b.id === 'footer')
    return (footer?.show ?? true) && config?.jokes?.warning !== false
  }
  return true
}

/**
 * Saved order first. A block added to the code since goes back next to its neighbours in the default
 * order, so it shows up where expected instead of vanishing or landing at the bottom.
 */
export function layoutOf(config: SiteConfig | null | undefined, page: LayoutPage): LayoutBlock[] {
  const known = LAYOUT_DEFAULTS[page]
  const saved = (config?.layout?.[page] ?? []).filter((b) => known.includes(b.id))
  const list = [...saved]
  for (const id of known) {
    if (list.some((b) => b.id === id)) continue
    const block = { id, show: shownWhenNew(config, page, id, saved) }
    const before = known.slice(0, known.indexOf(id)).reverse().find((prev) => list.some((b) => b.id === prev))
    list.splice(before === undefined ? 0 : list.findIndex((b) => b.id === before) + 1, 0, block)
  }
  return list.map((b) => ({ ...b, show: b.show || (LOCKED[page]?.includes(b.id) ?? false) }))
}

export function visibleBlocks(config: SiteConfig | null, page: LayoutPage): string[] {
  return layoutOf(config, page).filter((b) => b.show).map((b) => b.id)
}

export function isShown(config: SiteConfig | null | undefined, page: LayoutPage, id: string): boolean {
  return layoutOf(config, page).some((b) => b.id === id && b.show)
}

export const LAYOUT_PAGES: LayoutPage[] = ['home', 'infos']

export function layoutsOf(config: SiteConfig | null | undefined): Record<LayoutPage, LayoutBlock[]> {
  return Object.fromEntries(LAYOUT_PAGES.map((p) => [p, layoutOf(config, p)])) as Record<LayoutPage, LayoutBlock[]>
}

/** The games guests can open: switched on, and the quiz only once it has a question. */
export function playableGames(config: SiteConfig): (keyof SiteConfig['games'])[] {
  return (Object.keys(config.games) as (keyof SiteConfig['games'])[]).filter((id) => config.games[id] && (id !== 'quiz' || playableQuiz(config).length > 0))
}

/** The guest tab bar shows Gallery while it is on, and Games while a game can be played. */
export function tabShown(config: SiteConfig, tab: 'gallery' | 'games'): boolean {
  return tab === 'gallery' ? config.pages.gallery : playableGames(config).length > 0
}
