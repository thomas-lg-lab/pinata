import { site } from '../lib/site.svelte'
import { access } from '../lib/access.svelte'
import { route } from '../lib/router.svelte'
import { LOCALES, isLocale, matchLang, type Grammar, type Locale } from './locales'
import * as frTemplate from './fr/template'
import * as enTemplate from './en/template'
import { grammar as frGrammar } from './fr/grammar'
import { grammar as enGrammar } from './en/grammar'
import { guest as frGuest } from './fr/guest'
import { guest as enGuest } from './en/guest'
import { admin as frAdmin } from './fr/admin'
import { admin as enAdmin } from './en/admin'
import { message, type Msg, type Vars } from './message'

export { LOCALES, LOCALE_IDS, isLocale, matchLang, type Locale } from './locales'
export type { TextKey } from './fr/template'

const BUNDLES = {
  fr: { template: frTemplate, grammar: frGrammar, guest: frGuest, admin: frAdmin },
  en: { template: enTemplate, grammar: enGrammar, guest: enGuest, admin: enAdmin },
} satisfies Record<Locale, { template: typeof frTemplate; grammar: Grammar; guest: Record<keyof typeof frGuest, Msg>; admin: Record<keyof typeof frAdmin, Msg> }>

const UI_KEY = 'party.uiLang'
const GUEST_KEY = 'party.lang'

function stored(key: string): Locale | null {
  try {
    const value = localStorage.getItem(key)
    return isLocale(value) ? value : null
  } catch {
    return null
  }
}

function store(key: string, lang: Locale): void {
  try {
    localStorage.setItem(key, lang)
  } catch {
    /* private mode: the choice only lasts for this visit */
  }
}

const ui = $state<{ lang: Locale | null; guest: Locale | null; preview: Locale | null }>({ lang: stored(UI_KEY), guest: stored(GUEST_KEY), preview: null })

/** The party's default language: the one organizers type the main values in. */
export function defaultLang(): Locale {
  const value = site.record?.config.lang ?? access.info?.lang
  return isLocale(value) ? value : 'fr'
}

export function offeredLangs(): Locale[] {
  const value = site.record?.config.langs ?? access.info?.langs ?? []
  const offered = value.filter(isLocale)
  return offered.length ? offered : [defaultLang()]
}

export function browserLangs(): string[] {
  return typeof navigator === 'undefined' ? [] : [...(navigator.languages ?? [navigator.language])]
}

export function guestLang(): Locale {
  // The backstage shows guest texts (game titles, examples) next to the main values, which are in the default language.
  if (route.parts[0] === 'backstage') return defaultLang()
  const offered = offeredLangs()
  if (ui.preview && offered.includes(ui.preview)) return ui.preview
  if (ui.guest && offered.includes(ui.guest)) return ui.guest
  return matchLang(browserLangs(), offered) ?? defaultLang()
}

export function setGuestLang(lang: Locale): void {
  ui.guest = lang
  store(GUEST_KEY, lang)
}

/** The backstage's previews show a language without changing the organizer's own choice. */
export function setPreviewLang(lang: Locale | null): void {
  ui.preview = lang
}

export function uiLang(): Locale {
  return ui.lang ?? defaultLang()
}

export function setUiLang(lang: Locale): void {
  ui.lang = lang
  store(UI_KEY, lang)
}

export function bundle(lang: Locale) {
  return BUNDLES[lang]
}

export type GuestKey = keyof typeof frGuest
export type AdminKey = keyof typeof frAdmin

/** Interface text shown to guests, in the language they read the party in. */
export function g(key: GuestKey, vars: Vars = {}): string {
  return message(BUNDLES[guestLang()].guest, key, vars)
}

/** Guest interface text in a given language, for the backstage's examples and messages written for guests. */
export function gIn(lang: Locale, key: GuestKey, vars: Vars = {}): string {
  return message(BUNDLES[lang].guest, key, vars)
}

/** Interface text of the organizers' area, in the organizer's own language. */
export function a(key: AdminKey, vars: Vars = {}): string {
  return message(BUNDLES[uiLang()].admin, key, vars)
}

export function formatDate(value: Date | string, options: Intl.DateTimeFormatOptions, lang: Locale = guestLang()): string {
  const d = typeof value === 'string' ? new Date(value) : value
  if (Number.isNaN(d.getTime())) return String(value)
  return d.toLocaleString(LOCALES[lang].date, options)
}
