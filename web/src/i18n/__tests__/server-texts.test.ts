/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'
import { LOCALE_IDS, type Locale } from '../locales'
import { texts as frTexts } from '../fr/template'
import { texts as enTexts } from '../en/template'
import { grammar as frGrammar } from '../fr/grammar'
import { grammar as enGrammar } from '../en/grammar'
import type { Pronoun } from '../../lib/types'

// The server keeps its own copy of a few texts and of the grammar (pb/pb_hooks/lib/texts.js):
// these tests catch the two drifting apart.
type ServerLang = {
  texts: Record<string, string>
  vars: (p: { name: string; age: string; birth: string; year: string; pronoun: Pronoun }) => Record<string, string>
}
const source = readFileSync(fileURLToPath(new URL('../../../../pb/pb_hooks/lib/texts.js', import.meta.url)), 'utf8')
const sandbox = { module: { exports: {} as { LANGS: Record<Locale, ServerLang> } }, require: () => ({}), __hooks: '' }
runInNewContext(source, sandbox)
const { LANGS } = sandbox.module.exports

const web = { fr: { texts: frTexts, grammar: frGrammar }, en: { texts: enTexts, grammar: enGrammar } }

describe.each(LOCALE_IDS)('server texts (%s)', (lang) => {
  it('exists for every site language', () => {
    expect(LANGS[lang]).toBeDefined()
  })

  it('matches the default template texts', () => {
    for (const [key, value] of Object.entries(LANGS[lang].texts)) {
      expect(web[lang].texts[key as keyof typeof frTexts], key).toBe(value)
    }
  })

  it.each(['she', 'he', 'they'] as Pronoun[])('gives the same variables as the site grammar (%s)', (pronoun) => {
    for (const age of [1, 2, 3, 11, 12, 13, 21, 22, 30, 101, 111]) {
      const server = LANGS[lang].vars({ name: 'Mia', age: String(age), birth: '1997', year: '2027', pronoun })
      const site = web[lang].grammar.vars({ name: 'Mia', age, birth: '1997', year: '2027', pronoun })
      for (const [key, value] of Object.entries(server)) {
        expect(site[key], `${key} at ${age}`).toBe(String(value))
      }
    }
  })
})
