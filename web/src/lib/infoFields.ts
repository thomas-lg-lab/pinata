import type { SiteConfig } from './types'
import { LOCALES, type Locale, type Grammar } from '../i18n/locales'
import { grammar as fr } from '../i18n/fr/grammar'
import { grammar as en } from '../i18n/en/grammar'

const GRAMMARS: Record<Locale, Grammar> = { fr, en }

export const INFO_FIELDS = [
  'dateLabel', 'startLabel', 'endLabel', 'venueName', 'address', 'city', 'mapsUrl', 'wazeUrl',
  'dressCode', 'dressCodeText', 'rsvpDeadline', 'signature',
] as const satisfies readonly (keyof SiteConfig)[]
export type InfoField = (typeof INFO_FIELDS)[number]

type InfoConfig = Pick<SiteConfig, InfoField | 'eventDate'> & { timeZone?: string }

/** What guests get from an empty field: a value worked out from other fields, a bracketed example, or nothing. */
export type WhenEmpty = 'auto' | 'example' | 'hidden'

const PLACE = ['venueName', 'address', 'city'] as const

const filled = (value: unknown) => !!String(value ?? '').trim()

function eventDateOf(c: InfoConfig): Date | null {
  if (!c.eventDate) return null
  const d = new Date(c.eventDate)
  return Number.isNaN(d.getTime()) ? null : d
}

function zoneOf(c: InfoConfig): string | undefined {
  if (!c.timeZone) return undefined
  try {
    new Intl.DateTimeFormat('en', { timeZone: c.timeZone })
    return c.timeZone
  } catch {
    return undefined
  }
}

function hoursAndMinutes(date: Date, timeZone: string | undefined): [number, number] {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(date)
  const part = (type: 'hour' | 'minute') => Number(parts.find((p) => p.type === type)?.value ?? 0)
  return [part('hour'), part('minute')]
}

function placeQuery(c: InfoConfig): string {
  if (!filled(c.address) && !filled(c.city)) return ''
  return PLACE.map((k) => c[k].trim()).filter(Boolean).join(', ')
}

export function whenEmpty(c: InfoConfig, field: InfoField): WhenEmpty {
  if (field === 'dateLabel' || field === 'startLabel') return eventDateOf(c) ? 'auto' : 'example'
  if ((PLACE as readonly string[]).includes(field)) return PLACE.some((k) => filled(c[k])) ? 'hidden' : 'example'
  if (field === 'mapsUrl' || field === 'wazeUrl') return placeQuery(c) ? 'auto' : 'hidden'
  return 'hidden'
}

export function autoValue(c: InfoConfig, field: InfoField, lang: Locale): string {
  const date = eventDateOf(c)
  const timeZone = zoneOf(c)
  if (field === 'dateLabel' && date) {
    const text = date.toLocaleDateString(LOCALES[lang].date, { timeZone, weekday: 'long', day: 'numeric', month: 'long' })
    return text.charAt(0).toUpperCase() + text.slice(1)
  }
  if (field === 'startLabel' && date) return GRAMMARS[lang].time(...hoursAndMinutes(date, timeZone))
  const query = encodeURIComponent(placeQuery(c))
  if (field === 'mapsUrl' && query) return `https://www.google.com/maps/search/?api=1&query=${query}`
  if (field === 'wazeUrl' && query) return `https://waze.com/ul?q=${query}&navigate=yes`
  return ''
}

export function infoForGuests<T extends InfoConfig>(c: T, lang: Locale, example: (field: InfoField) => string): T {
  const out = { ...c }
  for (const field of INFO_FIELDS) {
    if (filled(c[field])) continue
    const mode = whenEmpty(c, field)
    out[field] = mode === 'auto' ? autoValue(c, field, lang) : mode === 'example' ? example(field) : ''
  }
  return out
}

export function missingInfo(c: InfoConfig): InfoField[] {
  return INFO_FIELDS.filter((field) => !filled(c[field]) && whenEmpty(c, field) === 'example')
}
