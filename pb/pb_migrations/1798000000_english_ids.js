/// <reference path="../pb_data/types.d.ts" />

// The earlier migrations stored French ids and have already run on existing databases, so they stay
// as they are: this one converts every database, fresh or not, to the English ids the code uses.
const PRESENCE = { oui: 'yes', non: 'no', peut: 'maybe' }
const GAMES = { tape: 'bonk', attrape: 'catch', habille: 'dressUp' }
const PRONOUNS = { elle: 'she', il: 'he', iel: 'they' }
const ERAS = { debuts: 'early', chouchous: 'childhood', ado: 'teen', adulte: 'adult', soiree: 'party' }
const TEXT_PREFIXES = { 'merci.': 'thanks.', 'game.tape.': 'game.bonk.', 'game.attrape.': 'game.catch.', 'game.habille.': 'game.dressUp.' }

const invert = (map) => Object.fromEntries(Object.entries(map).map(([k, v]) => [v, k]))
const scoreRule = (bonk, catchGame) =>
  `@request.body.hidden:isset = false && ((@request.body.game = "${bonk}" && @request.body.score <= 150) || (@request.body.game = "${catchGame}" && @request.body.score <= 400))`

function renameKeys(object, map) {
  if (!object || typeof object !== 'object') return object
  const out = {}
  for (const key of Object.keys(object)) {
    const target = map[key] || key
    if (!(target in out) || !(key in map)) out[target] = object[key]
  }
  return out
}

function renameTextKey(key, prefixes) {
  const prefix = Object.keys(prefixes).find((p) => key.indexOf(p) === 0)
  return prefix ? prefixes[prefix] + key.slice(prefix.length) : key
}

function convertConfig(config, m) {
  if (config.person && m.pronouns[config.person.pronoun]) config.person.pronoun = m.pronouns[config.person.pronoun]
  if (config.games) config.games = renameKeys(config.games, m.games)
  if (config.hostRecord) config.hostRecord = renameKeys(config.hostRecord, m.games)
  if (Array.isArray(config.eras)) {
    config.eras = config.eras.map((era) => (m.eras[era.id] ? Object.assign({}, era, { id: m.eras[era.id] }) : era))
  }
  if (config.texts && typeof config.texts === 'object') {
    for (const lang of Object.keys(config.texts)) {
      const texts = config.texts[lang] || {}
      const renamed = {}
      for (const key of Object.keys(texts)) renamed[renameTextKey(key, m.prefixes)] = texts[key]
      config.texts[lang] = renamed
    }
  }
  return config
}

function updateColumn(app, table, column, map) {
  for (const from of Object.keys(map)) {
    app.db().newQuery(`UPDATE ${table} SET ${column} = {:to} WHERE ${column} = {:from}`).bind({ from: from, to: map[from] }).execute()
  }
}

function convert(app, m) {
  const rsvps = app.findCollectionByNameOrId('rsvps')
  rsvps.fields.getByName('presence').values = m.presenceValues
  app.save(rsvps)
  updateColumn(app, 'rsvps', 'presence', m.presence)

  const scores = app.findCollectionByNameOrId('scores')
  scores.fields.getByName('game').values = m.gameValues
  scores.createRule = scoreRule(m.gameValues[0], m.gameValues[1])
  app.save(scores)
  updateColumn(app, 'scores', 'game', m.games)

  updateColumn(app, 'photos', 'era', m.eras)

  for (const record of app.findAllRecords('site')) {
    const config = JSON.parse(record.getString('config') || '{}')
    record.set('config', convertConfig(config, m))
    app.save(record)
  }
}

migrate((app) => {
  convert(app, {
    presence: PRESENCE,
    games: GAMES,
    pronouns: PRONOUNS,
    eras: ERAS,
    prefixes: TEXT_PREFIXES,
    presenceValues: ['yes', 'no', 'maybe'],
    gameValues: ['bonk', 'catch'],
  })
}, (app) => {
  convert(app, {
    presence: invert(PRESENCE),
    games: invert(GAMES),
    pronouns: invert(PRONOUNS),
    eras: invert(ERAS),
    prefixes: invert(TEXT_PREFIXES),
    presenceValues: ['oui', 'non', 'peut'],
    gameValues: ['tape', 'attrape'],
  })
})
