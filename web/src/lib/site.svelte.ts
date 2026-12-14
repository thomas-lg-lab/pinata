import { pb, fileUrl } from './pb'
import type { SiteConfig } from './types'
import { isLocale, type Locale } from '../i18n/locales'

interface SiteRecord {
  id: string
  collectionId: string
  config: SiteConfig
  hero: string
  face: string
  wink: string
}

export const site = $state<{ record: SiteRecord | null; error: boolean }>({ record: null, error: false })

export async function loadSite(): Promise<void> {
  try {
    site.record = normalize(await pb.collection('site').getFirstListItem<SiteRecord>(''))
    site.error = false
  } catch {
    site.error = true
  }
}

const TEXT_FIELDS = [
  'eventDate', 'timeZone', 'dateLabel', 'startLabel', 'endLabel', 'venueName', 'address', 'city', 'mapsUrl', 'wazeUrl',
  'dressCode', 'dressCodeText', 'rsvpDeadline', 'signature', 'messagesRevealDate',
] as const satisfies readonly (keyof SiteConfig)[]

function normalize(record: SiteRecord): SiteRecord {
  const c = record.config as Partial<SiteConfig>
  const lang: Locale = isLocale(c.lang) ? c.lang : 'fr'
  record.config = {
    ...c,
    person: { name: '', pronoun: 'she', birthYear: null, age: 30, ...c.person },
    brand: { name: '', logo: '', ...c.brand },
    eras: Array.isArray(c.eras) ? c.eras : null,
    layout: c.layout ?? {},
    lang,
    langs: [...new Set([lang, ...(Array.isArray(c.langs) ? c.langs : []).filter(isLocale)])],
    tr: c.tr && typeof c.tr === 'object' ? c.tr : {},
    texts: c.texts ?? {},
    hostRecord: c.hostRecord ?? { bonk: null, catch: null },
    infoItems: Array.isArray(c.infoItems) ? c.infoItems : [],
    contacts: Array.isArray(c.contacts) ? c.contacts : [],
    program: Array.isArray(c.program) ? c.program : [],
    quotes: Array.isArray(c.quotes) ? c.quotes : [],
    quiz: Array.isArray(c.quiz) ? c.quiz : [],
    jokes: { headRain: true, warning: true, ...c.jokes },
    ...Object.fromEntries(TEXT_FIELDS.map((k) => [k, typeof c[k] === 'string' ? c[k] : ''])),
    games: { bonk: true, catch: true, memory: true, quiz: true, dressUp: true, ...c.games },
    rsvp: { maybe: true, maybeDeadline: '', form: null, ...c.rsvp },
    pages: { gallery: true, photoUpload: true, ...c.pages },
  } as SiteConfig
  return record
}

export function config(): SiteConfig | null {
  return site.record?.config ?? null
}

export function siteImage(kind: 'hero' | 'face' | 'wink', thumb?: string): string {
  const record = site.record
  if (!record || !record[kind]) return ''
  return fileUrl(record, record[kind], thumb)
}

export async function saveSite(data: FormData): Promise<void> {
  if (!site.record) return
  site.record = normalize(await pb.collection('site').update<SiteRecord>(site.record.id, data))
}

/**
 * Each tab saves only the keys it owns, merged into the config as it is on the server right now,
 * so two organizers saving different tabs do not undo each other's changes.
 */
export async function saveConfig(patch: (fresh: SiteConfig) => Partial<SiteConfig>): Promise<void> {
  if (!site.record) return
  const fresh = normalize(await pb.collection('site').getOne<SiteRecord>(site.record.id))
  const config = { ...fresh.config, ...patch(fresh.config) }
  site.record = normalize(await pb.collection('site').update<SiteRecord>(site.record.id, { config }))
}
