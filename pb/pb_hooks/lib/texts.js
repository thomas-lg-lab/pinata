/// <reference path="../../pb_data/types.d.ts" />

// The texts themselves are built from web/src/i18n into i18n.js by `npm run build`.
const { LANGS, PRONOUN_INDEX } = require(`${__hooks}/lib/i18n.js`)

function siteConfig(app) {
  try {
    const record = app.findFirstRecordByFilter('site', '')
    const config = JSON.parse(record.getString('config') || '{}')
    return { record: record, config: config !== null && typeof config === 'object' && !Array.isArray(config) ? config : {} }
  } catch (_) {
    return { record: null, config: {} }
  }
}

function isLang(lang) {
  return typeof lang === 'string' && Object.prototype.hasOwnProperty.call(LANGS, lang)
}

function langOf(config) {
  return isLang(config.lang) ? config.lang : 'fr'
}

function offeredLangs(config) {
  const out = [langOf(config)]
  for (const lang of Array.isArray(config.langs) ? config.langs : []) {
    if (isLang(lang) && out.indexOf(lang) === -1) {
      out.push(lang)
    }
  }
  return out
}

function pickLang(config, lang) {
  return offeredLangs(config).indexOf(lang) !== -1 ? lang : langOf(config)
}

// The site sends the language the guest chose as Accept-Language, not the browser's own.
function requestLang(e, config) {
  // An organizer may read the backstage in a language the party does not offer to guests.
  const offered = e && e.auth ? Object.keys(LANGS) : offeredLangs(config)
  // The event of a record or realtime hook carries its request one level down. Not requestInfo(): it parses the
  // body, and a request refused at the gate must be refused without reading it.
  const request = e && (e.request || (e.requestEvent && e.requestEvent.request))
  const header = request ? String(request.header.get('Accept-Language') || '') : ''
  for (const part of header.split(',')) {
    const base = part.split(';')[0].trim().split('-')[0].toLowerCase()
    if (offered.indexOf(base) !== -1) {
      return base
    }
  }
  return langOf(config)
}

function message(app, key, e) {
  const config = siteConfig(app).config
  return LANGS[requestLang(e, config)].messages[key]
}

function fill(template, config, lang) {
  const grammar = LANGS[lang]
  const person = config.person || {}
  const ph = grammar.placeholders
  const vars = grammar.vars({
    name: person.name || ph.name,
    age: Number(person.age) || 0,
    birth: person.birthYear ? String(person.birthYear) : ph.birth,
    year: person.birthYear ? String(person.birthYear + person.age) : ph.year,
    pronoun: person.pronoun,
  })
  const index = PRONOUN_INDEX[person.pronoun] || 0
  return String(template).replace(/\{([^{}]*)\}/g, (match, inner) => {
    if (inner.indexOf('|') !== -1) {
      return inner.split('|')[index] || ''
    }
    return Object.prototype.hasOwnProperty.call(vars, inner) ? String(vars[inner]) : match
  })
}

function text(config, key, lang) {
  const chosen = isLang(lang) ? lang : langOf(config)
  const custom = ((config.texts || {})[chosen] || {})[key] || ''
  return fill(custom && String(custom).trim() ? custom : LANGS[chosen].texts[key], config, chosen)
}

module.exports = { LANGS, siteConfig, langOf, offeredLangs, pickLang, requestLang, message, text }
