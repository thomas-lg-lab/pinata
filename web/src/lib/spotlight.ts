import { PREVIEW_NO_TOKEN, PREVIEW_TOKEN } from './myrsvp'
import { t, TEXT_KEYS } from './texts'
import { config } from './site.svelte'
import { a, g, type GuestKey, type TextKey } from '../i18n/index.svelte'
import { GAME_PATHS, gamePath } from './routes'
import { withPlaceholders } from './placeholders'
import { INFO_FIELDS, type InfoField } from './infoFields'

const PARAM = 'show'

export type Place = { path: string; previewOnly?: boolean } | { note: string; mock: 'share' | 'mail' | 'calendar' | 'end' | 'none' }

export function placeOf(key: TextKey): Place {
  const [scope, id, part] = key.split('.')
  if (scope === 'home') return { path: '' }
  if (scope === 'rsvp') return { path: 'reply' }
  if (key === 'thanks.leadNo') return { path: `thanks/${PREVIEW_NO_TOKEN}` }
  if (scope === 'thanks') return { path: `thanks/${PREVIEW_TOKEN}` }
  if (scope === 'gallery') return { path: 'gallery' }
  if (scope === 'games') return { path: 'games' }
  if (scope === 'leaderboard') return { path: gamePath('bonk') }
  if (scope === 'misc') return { path: 'not-found' }
  if (scope === 'game') {
    if (part === 'title' || part === 'text') return { path: 'games' }
    if (part === 'intro' || part === 'lead') return { path: gamePath(id as keyof typeof GAME_PATHS) }
    return { note: a('spot.gameEnd'), mock: 'end' }
  }
  if (scope === 'share') return { note: a('spot.share'), mock: 'share' }
  if (scope === 'mail') return { note: a('spot.mail'), mock: 'mail' }
  if (scope === 'calendar') return { note: a('spot.calendar'), mock: 'calendar' }
  if (scope === 'gate') return { path: 'gate-preview', previewOnly: true }
  return { note: '', mock: 'none' }
}

/** Practical-info fields: the home page shows only the essentials, the rest lives on the info page. */
const HOME_FIELDS: InfoField[] = ['rsvpDeadline', 'signature']

export function infoLink(field: InfoField): string {
  return `#/${HOME_FIELDS.includes(field) ? '' : 'info'}?${PARAM}=info.${field}`
}

/** The only way a `guest.` key gets into an address, so spotlight reads back a key the compiler checked. */
export function guestTextLink(key: GuestKey, path: string): string {
  return `#/${path}?${PARAM}=guest.${key}`
}

export function siteLink(key: TextKey, path: string): string {
  return `#/${path}?${PARAM}=${encodeURIComponent(key)}`
}

function clean(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

function find(target: string): Element | null {
  for (const el of document.querySelectorAll('[alt], [aria-label]')) {
    if (clean(el.getAttribute('alt') ?? el.getAttribute('aria-label') ?? '') === target) return el
  }
  let best: Element | null = null
  for (const el of document.body.querySelectorAll('*')) {
    if (el.closest('script, style') || !clean(el.textContent ?? '').includes(target)) continue
    if (!best || best.contains(el)) best = el
  }
  return best
}

function toast(message: string): void {
  const box = document.createElement('p')
  box.className = 'spotlight-toast'
  box.setAttribute('role', 'status')
  box.textContent = message
  document.body.append(box)
  setTimeout(() => box.remove(), 4500)
}

export function spotlight(): void {
  const [path, query = ''] = location.hash.split('?')
  const key = new URLSearchParams(query).get(PARAM)
  if (!key) return
  history.replaceState(null, '', path)
  if (key.startsWith('guest.')) {
    highlightText(g(key.slice(6) as GuestKey))
    return
  }
  if (key.startsWith('info.')) {
    const field = key.slice(5) as InfoField
    if (!(INFO_FIELDS as readonly string[]).includes(field)) {
      toast(a('spot.notShown'))
      return
    }
    const c = config()
    const value = c ? String(withPlaceholders(c)[field] ?? '').trim() : ''
    if (value) highlightText(value)
    else toast(a('spot.hiddenEmpty'))
    return
  }
  if ((TEXT_KEYS as readonly string[]).includes(key)) highlight(key as TextKey)
  else toast(a('spot.notShown'))
}

export function highlight(key: TextKey): void {
  highlightText(t(key, { n: config()?.quiz.length ?? 0 }))
}

function highlightText(text: string): void {
  document.querySelectorAll('.spotlight').forEach((el) => el.classList.remove('spotlight'))
  const target = clean(text)
  const el = target ? find(target) : null
  if (!el) {
    toast(a('spot.notShown'))
    return
  }
  el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  el.classList.remove('spotlight')
  void (el as HTMLElement).offsetWidth
  el.classList.add('spotlight')
  setTimeout(() => el.classList.remove('spotlight'), 4000)
}
