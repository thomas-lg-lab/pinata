import { site } from '../lib/site.svelte'
import { access } from '../lib/access.svelte'
import { LOCALES, isLocale, type Grammar, type Locale } from './locales'
import * as frTemplate from './fr/template'
import * as enTemplate from './en/template'
import { grammar as frGrammar } from './fr/grammar'
import { grammar as enGrammar } from './en/grammar'
import { guest as frGuest } from './fr/guest'
import { guest as enGuest } from './en/guest'
import { admin as frAdmin } from './fr/admin'
import { admin as enAdmin } from './en/admin'

export { LOCALES, LOCALE_IDS, isLocale, type Locale } from './locales'
export type { TextKey } from './fr/template'

type Vars = Record<string, string | number>
type Msg = string | ((v: Vars) => string)

const BUNDLES = {
  fr: { template: frTemplate, grammar: frGrammar, guest: frGuest, admin: frAdmin },
  en: { template: enTemplate, grammar: enGrammar, guest: enGuest, admin: enAdmin },
} satisfies Record<Locale, { template: typeof frTemplate; grammar: Grammar; guest: Record<keyof typeof frGuest, Msg>; admin: Record<keyof typeof frAdmin, Msg> }>

const UI_KEY = 'party.uiLang'

function storedUiLang(): Locale | null {
  try {
    const value = localStorage.getItem(UI_KEY)
    return isLocale(value) ? value : null
  } catch {
    return null
  }
}

const ui = $state<{ lang: Locale | null }>({ lang: storedUiLang() })

export function siteLang(): Locale {
  const value = site.record?.config.lang ?? access.info?.lang
  return isLocale(value) ? value : 'fr'
}

export function uiLang(): Locale {
  return ui.lang ?? siteLang()
}

export function setUiLang(lang: Locale): void {
  ui.lang = lang
  try {
    localStorage.setItem(UI_KEY, lang)
  } catch {
    /* private mode: the choice only lasts for this visit */
  }
}

export function bundle(lang: Locale) {
  return BUNDLES[lang]
}

function render(msg: Msg | undefined, vars: Vars, key: string): string {
  if (msg === undefined) return key
  if (typeof msg === 'function') return msg(vars)
  return msg.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match))
}

export type GuestKey = keyof typeof frGuest
export type AdminKey = keyof typeof frAdmin

/** Interface text shown to guests, in the party's language. */
export function g(key: GuestKey, vars: Vars = {}): string {
  return render(BUNDLES[siteLang()].guest[key] as Msg, vars, key)
}

/** Interface text of the organizers' area, in the organizer's own language. */
export function a(key: AdminKey, vars: Vars = {}): string {
  return render(BUNDLES[uiLang()].admin[key] as Msg, vars, key)
}

export function formatDate(value: Date | string, options: Intl.DateTimeFormatOptions, lang: Locale = siteLang()): string {
  const d = typeof value === 'string' ? new Date(value) : value
  if (Number.isNaN(d.getTime())) return String(value)
  return d.toLocaleString(LOCALES[lang].date, options)
}
