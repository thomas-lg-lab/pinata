import { TRANSLATED_FIELDS, type ConfigTexts, type EraDef, type FormQuestion, type SiteConfig, type Tr, type TranslatedField } from './types'
import { whenEmpty } from './infoFields'
import { optionIdsOf } from './rsvpForm'
import type { Locale } from '../i18n/locales'

const filled = (value: unknown) => typeof value === 'string' && value.trim() !== ''

export function pick(main: string, translation: string | undefined): string {
  return filled(translation) ? translation! : main
}

export function pickList(main: string[], translation: string[] | undefined): string[] {
  return main.map((value, i) => pick(value, translation?.[i]))
}

function mainText(c: SiteConfig, field: TranslatedField): string {
  return field === 'maybeDeadline' ? c.rsvp.maybeDeadline : c[field]
}

type Item<T> = { tr?: Tr<T> }

function localizeItem<T extends object, I extends Item<T> & T>(item: I, lang: Locale, keys: (keyof T & keyof I)[]): I {
  const tr = item.tr?.[lang]
  if (!tr) return item
  const out = { ...item }
  for (const key of keys) {
    const main = item[key]
    out[key] = (Array.isArray(main) ? pickList(main as string[], tr[key] as string[] | undefined) : pick(main as string, tr[key] as string | undefined)) as I[typeof key]
  }
  return out
}

/** What guests reading `lang` see: every translated text in place of its main value. The reply form keeps its main values. */
export function localizeConfig(c: SiteConfig, lang: Locale): SiteConfig {
  if (lang === c.lang) return c
  const tr = c.tr?.[lang] ?? {}
  const out: SiteConfig = { ...c, rsvp: { ...c.rsvp } }
  for (const field of TRANSLATED_FIELDS) {
    const main = mainText(c, field)
    // A date or time worked out from the exact date reads better in the guest's language than the untranslated main value.
    const value = !filled(tr[field]) && (field === 'dateLabel' || field === 'startLabel') && whenEmpty(c, field) === 'auto' ? '' : pick(main, tr[field])
    if (field === 'maybeDeadline') out.rsvp.maybeDeadline = value
    else out[field] = value
  }
  out.quotes = pickList(c.quotes, tr.quotes)
  out.program = c.program.map((p) => localizeItem(p, lang, ['time', 'label']))
  out.contacts = c.contacts.map((p) => localizeItem(p, lang, ['note']))
  out.infoItems = c.infoItems.map((p) => localizeItem(p, lang, ['title', 'text']))
  out.quiz = c.quiz.map((p) => localizeItem(p, lang, ['q', 'answers']))
  out.eras = c.eras?.map((e) => localizeItem(e, lang, ['title'])) ?? null
  return out
}

export function localizeEra(def: EraDef, lang: Locale): EraDef {
  return localizeItem(def, lang, ['title'])
}

/** A question as a guest reading `lang` sees it; each choice is sent as its option's id. */
export function localizeQuestion(q: FormQuestion, lang: Locale): { label: string; choices: [string, string][] } {
  const tr = q.tr?.[lang]
  return { label: pick(q.label, tr?.label), choices: q.options.map((o, i) => [optionIdsOf(q)[i], pick(o, tr?.options?.[i])]) }
}

/** The config-level translations of `keys` from a draft, merged into the ones saved by other tabs. */
export function mergeTr(saved: Tr<ConfigTexts> | undefined, draft: Tr<ConfigTexts>, keys: (keyof ConfigTexts)[]): Tr<ConfigTexts> {
  const out: Tr<ConfigTexts> = { ...saved }
  for (const [lang, texts] of Object.entries(draft) as [Locale, Partial<ConfigTexts>][]) {
    const merged: Partial<ConfigTexts> = { ...out[lang] }
    for (const key of keys) {
      if (texts[key] === undefined) delete merged[key]
      else (merged as Record<string, unknown>)[key] = texts[key]
    }
    out[lang] = merged
  }
  return out
}

function swapItem<T extends object, I extends Item<T> & T>(item: I, from: Locale, to: Locale, keys: (keyof T & keyof I)[]): I {
  const target = item.tr?.[to]
  if (!target) return item
  const out = { ...item }
  const back: Partial<T> = { ...item.tr?.[from] }
  for (const key of keys) {
    const main = item[key]
    const translation = target[key]
    if (Array.isArray(main)) {
      const list = (translation as string[] | undefined) ?? []
      if (!list.some(filled)) continue
      out[key] = pickList(main as string[], list) as I[typeof key]
      back[key] = (main as string[]).map((m, i) => (filled(list[i]) ? m : '')) as unknown as T[typeof key]
    } else if (filled(translation)) {
      out[key] = translation as I[typeof key]
      back[key] = main
    }
  }
  const tr: Tr<T> = { ...item.tr, [from]: back }
  delete tr[to]
  out.tr = tr
  return out
}

/**
 * The keys to save when the default language goes from `c.lang` to `to`: a main value and its `to` translation trade places,
 * so the backstage keeps showing the main values above their translations.
 */
export function swapDefaultLang(c: SiteConfig, to: Locale): Partial<SiteConfig> {
  const from = c.lang
  if (from === to) return {}
  const target = c.tr?.[to] ?? {}
  const back: Partial<ConfigTexts> = { ...c.tr?.[from] }
  const out: Partial<SiteConfig> = { rsvp: { ...c.rsvp } }
  for (const field of TRANSLATED_FIELDS) {
    if (!filled(target[field])) continue
    back[field] = mainText(c, field)
    if (field === 'maybeDeadline') out.rsvp!.maybeDeadline = target[field]!
    else out[field] = target[field]!
  }
  if (target.quotes?.some(filled)) {
    back.quotes = c.quotes.map((q, i) => (filled(target.quotes?.[i]) ? q : ''))
    out.quotes = pickList(c.quotes, target.quotes)
  }
  const tr: Tr<ConfigTexts> = { ...c.tr, [from]: back }
  delete tr[to]
  out.tr = tr
  out.program = c.program.map((p) => swapItem(p, from, to, ['time', 'label']))
  out.contacts = c.contacts.map((p) => swapItem(p, from, to, ['note']))
  out.infoItems = c.infoItems.map((p) => swapItem(p, from, to, ['title', 'text']))
  out.quiz = c.quiz.map((p) => swapItem(p, from, to, ['q', 'answers']))
  out.eras = c.eras?.map((e) => swapItem(e, from, to, ['title'])) ?? null
  out.rsvp!.form = c.rsvp.form?.map((i) => (i.kind === 'question' ? swapItem(i, from, to, ['label', 'options']) : i)) ?? null
  return out
}

/** How many of the site's own texts the organizers rewrote in the main language and not in `lang`. */
export function untranslatedTexts(c: SiteConfig, lang: Locale): number {
  const theirs = c.texts?.[lang] ?? {}
  return Object.entries(c.texts?.[c.lang] ?? {}).filter(([key, text]) => filled(text) && !filled(theirs[key])).length
}

/** How many texts the organizers typed that have no `lang` translation yet. */
export function untranslated(c: SiteConfig, lang: Locale): number {
  const tr = c.tr?.[lang] ?? {}
  let n = TRANSLATED_FIELDS.filter((f) => filled(mainText(c, f)) && !filled(tr[f])).length
  const count = <T>(items: (T & Item<Record<string, unknown>>)[], keys: string[]) => {
    for (const item of items) {
      for (const key of keys) {
        const main = (item as Record<string, unknown>)[key]
        const translation = item.tr?.[lang]?.[key]
        const missing = Array.isArray(main) ? main.some((m, i) => filled(m) && !filled((translation as string[] | undefined)?.[i])) : filled(main) && !filled(translation)
        if (missing) n++
      }
    }
  }
  if (c.quotes.some((q, i) => filled(q) && !filled(tr.quotes?.[i]))) n++
  count(c.program, ['time', 'label'])
  count(c.contacts, ['note'])
  count(c.infoItems, ['title', 'text'])
  count(c.quiz, ['q', 'answers'])
  count(c.eras ?? [], ['title'])
  count((c.rsvp.form ?? []).filter((i): i is FormQuestion => i.kind === 'question'), ['label', 'options'])
  return n
}
