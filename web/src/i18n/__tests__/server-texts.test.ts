/// <reference types="node" />
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'
import { build } from 'vite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { LANGS as SOURCE, SERVER_TEXT_KEYS } from '../server'
import { LOCALE_IDS, PRONOUN_INDEX } from '../locales'
import { fillTemplate } from '../fill'
import { templateVars } from '../vars'

const web = fileURLToPath(new URL('../../..', import.meta.url))
const out = mkdtempSync(join(tmpdir(), 'pinata-i18n-'))

type Bundle = typeof import('../server')
type Texts = {
  langOf: (config: object) => string
  offeredLangs: (config: object) => string[]
  pickLang: (config: object, lang: unknown) => string
  requestLang: (e: object, config: object) => string
  text: (config: object, key: string, lang?: string) => string
}

// PocketBase runs hooks in goja: no require beyond its own, and no Intl. The sandbox has neither.
function run<T>(source: string, require: (path: string) => unknown = () => ({})): T {
  const sandbox = { module: { exports: {} as T }, exports: {} as T, require, __hooks: '/hooks', Intl: undefined }
  sandbox.module.exports = sandbox.exports
  runInNewContext(source, sandbox)
  return sandbox.module.exports
}

let bundle: Bundle
let texts: Texts

beforeAll(async () => {
  await build({ configFile: join(web, 'vite.hooks.config.ts'), root: web, logLevel: 'silent', build: { outDir: out } })
  bundle = run<Bundle>(readFileSync(join(out, 'i18n.js'), 'utf8'))
  const textsSource = readFileSync(join(web, '../pb/pb_hooks/lib/texts.js'), 'utf8')
  texts = run<Texts>(textsSource, (path) => (path.endsWith('/lib/i18n.js') ? bundle : {}))
}, 30000)

afterAll(() => rmSync(out, { recursive: true, force: true }))

const header = (value: string, extra: object = {}) => ({ request: { header: { get: () => value } }, ...extra })
const party = { lang: 'fr', langs: ['fr', 'en'], person: { name: 'Mia', age: 31, pronoun: 'she', birthYear: 1996 } }

describe('the generated server texts', () => {
  it.each(LOCALE_IDS)('carry the site texts and messages (%s)', (lang) => {
    for (const key of SERVER_TEXT_KEYS) expect(bundle.LANGS[lang].texts[key], key).toBe(SOURCE[lang].texts[key])
    expect(bundle.LANGS[lang].messages.wrongCode).toBe(SOURCE[lang].messages.wrongCode)
    expect(bundle.LANGS[lang].messages.mail('Léa', 'https://x/#/reply/t')).toContain('https://x/#/reply/t')
  })

  it('fill templates without Intl, in each language', () => {
    expect(texts.text(party, 'share.title', 'fr')).toBe('Mia a 31 ans')
    expect(texts.text(party, 'mail.subject', 'en')).toBe('Your reply for Mia’s 31st birthday')
    expect(texts.text({ ...party, texts: { en: { 'gate.title': 'Hi {name}' } } }, 'gate.title', 'en')).toBe('Hi Mia')
  })

  it('agree a counted word with the age without Intl, in each language', () => {
    const baby = { ...party, person: { ...party.person, age: 1 } }
    expect(texts.text(baby, 'share.title', 'fr')).toBe('Mia a 1 an')
    expect(texts.text(baby, 'calendar.summary', 'fr')).toBe('Le premier anniversaire de Mia')
    expect(texts.text(party, 'calendar.summary', 'fr')).toBe('Les 31 ans de Mia')
    expect(texts.text(baby, 'mail.subject', 'en')).toBe('Your reply for Mia’s 1st birthday')
    expect(texts.text({ ...baby, texts: { en: { 'gate.title': '{age} {age:year|years}' } } }, 'gate.title', 'en')).toBe('1 year')
  })
})

describe('the server and the site', () => {
  const people = [0, 1, 2].flatMap((age) => ['Mia', 'Inès'].map((name) => ({ name, age, pronoun: 'they' as const, birthYear: 1996 })))

  it.each(LOCALE_IDS)('fill every server text the way the site does (%s)', (lang) => {
    for (const person of people) {
      for (const key of SERVER_TEXT_KEYS) {
        const site = fillTemplate(SOURCE[lang].texts[key], templateVars(person, lang), PRONOUN_INDEX[person.pronoun], lang)
        expect(texts.text({ ...party, person }, key, lang), `${key} ${person.name} ${person.age}`).toBe(site)
      }
    }
  })

  it('fill a text the organizers left in the other language with its own variables, as the site does', () => {
    expect(texts.text({ ...party, texts: { en: { 'gate.title': 'Bienvenue chez {prenom}' } } }, 'gate.title', 'en')).toBe('Bienvenue chez Mia')
    expect(texts.text({ ...party, texts: { fr: { 'gate.title': 'Welcome to {name}’s party' } } }, 'gate.title', 'fr')).toBe('Welcome to Mia’s party')
  })
})

describe('the server language', () => {
  it('offers the default language first, without duplicates or unknown ones', () => {
    expect(texts.offeredLangs({ lang: 'en', langs: ['fr', 'en', 'de'] })).toEqual(['en', 'fr'])
    expect(texts.offeredLangs({})).toEqual(['fr'])
  })

  it('keeps a language only when the party offers it', () => {
    expect(texts.pickLang(party, 'en')).toBe('en')
    expect(texts.pickLang({ lang: 'fr' }, 'en')).toBe('fr')
    expect(texts.pickLang(party, 'de')).toBe('fr')
  })

  it('follows the first offered language of Accept-Language', () => {
    expect(texts.requestLang(header('de-DE,en-GB;q=0.8,fr;q=0.5'), party)).toBe('en')
    expect(texts.requestLang(header('en'), { lang: 'fr' })).toBe('fr')
    expect(texts.requestLang(header(''), { lang: 'en' })).toBe('en')
  })

  it('reads the header of a record hook, whose event carries the request one level down', () => {
    expect(texts.requestLang({ requestEvent: header('en') }, party)).toBe('en')
  })

  it('gives a signed-in organizer a language the party does not offer, and a guest never', () => {
    expect(texts.requestLang(header('en', { auth: {} }), { lang: 'fr' })).toBe('en')
    expect(texts.requestLang(header('en', { auth: null }), { lang: 'fr' })).toBe('fr')
  })
})
