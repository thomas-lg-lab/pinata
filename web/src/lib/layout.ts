import type { LayoutBlock, LayoutPage, SiteConfig } from './types'

export const LAYOUT_DEFAULTS: Record<LayoutPage, string[]> = {
  home: ['intro', 'hero', 'countdown', 'rsvp', 'essentials', 'game', 'footer'],
  infos: ['when', 'where', 'dressCode', 'program', 'goodToKnow', 'contacts', 'rsvp'],
}

/** Blocks a page cannot do without, so it never ends up empty or without its title. */
export const LOCKED: Partial<Record<LayoutPage, string[]>> = { home: ['intro'] }

/** Saved order first, then any block added to the code since, so a new block shows up instead of vanishing. */
export function layoutOf(config: SiteConfig | null | undefined, page: LayoutPage): LayoutBlock[] {
  const known = LAYOUT_DEFAULTS[page]
  const saved = (config?.layout?.[page] ?? []).filter((b) => known.includes(b.id))
  const missing = known.filter((id) => !saved.some((b) => b.id === id)).map((id) => ({ id, show: true }))
  return [...saved, ...missing].map((b) => ({ ...b, show: b.show || (LOCKED[page]?.includes(b.id) ?? false) }))
}

export function visibleBlocks(config: SiteConfig | null, page: LayoutPage): string[] {
  return layoutOf(config, page).filter((b) => b.show).map((b) => b.id)
}

export const LAYOUT_PAGES: LayoutPage[] = ['home', 'infos']

export function layoutsOf(config: SiteConfig | null | undefined): Record<LayoutPage, LayoutBlock[]> {
  return Object.fromEntries(LAYOUT_PAGES.map((p) => [p, layoutOf(config, p)])) as Record<LayoutPage, LayoutBlock[]>
}
