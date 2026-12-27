import { pb, fileUrl, requestLang } from './pb'
import type { ConfigTexts, SiteConfig } from './types'
import { isLocale, type Locale } from '../i18n/locales'
import { server as frServer } from '../i18n/fr/server'
import { server as enServer } from '../i18n/en/server'
import { changedElsewhere, translationsChangedElsewhere } from './configMerge'
import { INFO_FIELDS } from './infoFields'

interface SiteRecord {
  id: string
  collectionId: string
  config: SiteConfig
  hero: string
  face: string
  wink: string
  updated: string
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

const TEXT_FIELDS = [...INFO_FIELDS, 'eventDate', 'timeZone', 'messagesRevealDate'] as const satisfies readonly (keyof SiteConfig)[]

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
    rsvp: { maybe: true, contact: true, maybeDeadline: '', form: null, ...c.rsvp },
    pages: { gallery: true, photoUpload: true, ...c.pages },
  } as SiteConfig
  return record
}

export function config(): SiteConfig | null {
  return site.record?.config ?? null
}

/** For the backstage: App opens it only once the site is loaded, and closes it if a later load fails. */
export function loadedConfig(): SiteConfig {
  if (!site.record) throw new Error('The site config is read before the site is loaded: App opens the backstage only after loadSite.')
  return site.record.config
}

export function siteImage(kind: 'hero' | 'face' | 'wink', thumb?: string): string {
  const record = site.record
  if (!record || !record[kind]) return ''
  return fileUrl(record, record[kind], thumb)
}

/**
 * Only the images are taken from the answer: the config stays as the open tab shows it, or saveConfig would compare
 * the tab's edits with a config the organizer never saw and miss a conflict.
 */
export async function saveSite(data: FormData): Promise<void> {
  if (!site.record) return
  const saved = await pb.collection('site').update<SiteRecord>(site.record.id, data)
  site.record = { ...site.record, hero: saved.hero, face: saved.face, wink: saved.wink }
}

/**
 * Each tab saves only the keys it owns, merged into the config as it is on the server right now,
 * so two organizers saving different tabs do not undo each other's changes. A key the tab owns that changed on the
 * server since the tab showed it means the same settings were edited twice: saving would erase the other edit. Keys
 * several tabs merge field by field (tr) are not owned by any: a tab names the translations it writes in `translated`,
 * and they are held to the same rule.
 */
export async function saveConfig(owned: (keyof SiteConfig)[], patch: (fresh: SiteConfig) => Partial<SiteConfig>, translated: (keyof ConfigTexts)[] = []): Promise<void> {
  if (!site.record) return
  const shown = site.record.config
  const fresh = normalize(await pb.collection('site').getOne<SiteRecord>(site.record.id))
  if (changedElsewhere(owned, shown, fresh.config).length || translationsChangedElsewhere(translated, shown.tr, fresh.config.tr)) throw staleSave()
  const config = { ...fresh.config, ...patch(fresh.config) }
  site.record = normalize(await pb.collection('site').update<SiteRecord>(site.record.id, { config }, { headers: { 'X-Site-Version': fresh.updated, 'X-Form-Option-Ids': '1' } }))
}

/** Shaped like the server's own 409, in the language it would answer in, so every tab shows it through errorMessage. */
function staleSave() {
  const message = { fr: frServer, en: enServer }[requestLang()].siteChanged
  return Object.assign(new Error(message), { status: 409, response: { data: { config: { code: 'site_changed', message } } } })
}
