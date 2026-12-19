import { brandLogo } from './brand'
import { THEME_KEYS } from './theme'
import type { Theme } from './types'

/** The title is left alone unless given: on the site, App names the tab after the page shown. */
export function applyTheme(theme: Theme, logo: string = brandLogo(), title?: string): void {
  const root = document.documentElement.style
  for (const key of THEME_KEYS) {
    if (/^#[0-9a-fA-F]{6}$/.test(theme[key])) root.setProperty(`--${key}`, theme[key])
  }
  logo = logo.replace(/[<>&"]/g, '')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="29" fill="${theme.pink}" stroke="${theme.ink}" stroke-width="4"/><text x="32" y="41" text-anchor="middle" font-family="Arial, sans-serif" font-weight="900" font-size="${logo.length > 3 ? 18 : 24}" fill="${theme.ink}">${logo}</text></svg>`
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  if (icon) icon.href = `data:image/svg+xml,${encodeURIComponent(svg)}`
  if (title !== undefined) document.title = title
}
