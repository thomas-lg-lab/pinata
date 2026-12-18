// Entry point of pb/pb_hooks/lib/i18n.js, built by `npm run build` (vite.hooks.config.ts): what the server writes itself
// comes from the same files as the site, so the two cannot drift apart.
import { LOCALE_IDS, PRONOUN_INDEX, type Locale } from './locales'
import { texts as frTexts } from './fr/template'
import { texts as enTexts } from './en/template'
import { grammar as frGrammar } from './fr/grammar'
import { grammar as enGrammar } from './en/grammar'
import { server as frServer } from './fr/server'
import { server as enServer } from './en/server'

export const SERVER_TEXT_KEYS = ['share.title', 'share.ogTitle', 'share.description', 'gate.title', 'gate.text', 'mail.sender', 'mail.subject', 'calendar.summary'] as const

function serverTexts(texts: typeof frTexts): Record<(typeof SERVER_TEXT_KEYS)[number], string> {
  return Object.fromEntries(SERVER_TEXT_KEYS.map((key) => [key, texts[key]])) as Record<(typeof SERVER_TEXT_KEYS)[number], string>
}

export const LANGS = {
  fr: { placeholders: frGrammar.placeholders, vars: frGrammar.vars, texts: serverTexts(frTexts), messages: frServer },
  en: { placeholders: enGrammar.placeholders, vars: enGrammar.vars, texts: serverTexts(enTexts), messages: enServer },
} satisfies Record<Locale, unknown>

export { LOCALE_IDS, PRONOUN_INDEX }
export { fillTemplate } from './fill'
