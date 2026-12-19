// Migrations applied to a database that already holds a party's form and its replies, then reverted.
import { after, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { bin, cleanUp, root, siteExpected, startServer, tempDir } from './helpers.mjs'

after(cleanUp)

const allMigrations = join(root, 'pb', 'pb_migrations')

/** The migrations up to `last`, with or without it: later ones must not change what "the last one applied" is. */
function migrationsUpTo(last, included) {
  const dir = tempDir()
  for (const file of readdirSync(allMigrations).filter((name) => (included ? name <= last : name < last))) {
    copyFileSync(join(allMigrations, file), join(dir, file))
  }
  return dir
}

function migrate(dataDir, migrationsDir, ...args) {
  const run = spawnSync(bin, ['migrate', ...args, '--dir', dataDir, '--migrationsDir', migrationsDir], { encoding: 'utf8', input: 'y\n' })
  assert.equal(run.status, 0, run.stdout + run.stderr)
}

describe('option ids', () => {
  it('gives ids to the options of a form in use and moves its answers to them, both ways', async () => {
    const dataDir = tempDir()
    const before = migrationsUpTo('1798400000_option_ids.js', false)
    const withIds = migrationsUpTo('1798400000_option_ids.js', true)
    const question = { kind: 'question', id: 'qsize', type: 'choice', label: 'Taille ?', options: ['Petit', 'Moyen'], comingOnly: false, tr: { en: { options: ['Small', 'Medium'] } } }
    const state = async (server) => {
      const get = async (path) => (await fetch(server.base + path, { headers: { Authorization: server.token } })).json()
      const site = (await get('/api/collections/site/records')).items[0]
      const replies = (await get('/api/collections/rsvps/records?sort=created')).items
      return { site, form: site.config.rsvp.form, answers: replies.map((reply) => reply.answers.qsize), updated: replies.map((reply) => reply.updated) }
    }

    let server = await startServer({ dataDir, migrationsDir: before })
    const { site } = await state(server)
    const saved = await fetch(`${server.base}/api/collections/site/records/${site.id}`, {
      method: 'PATCH',
      headers: { Authorization: server.token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ config: { ...site.config, rsvp: { maybe: true, form: [question] } } }),
    })
    assert.equal(saved.status, 200, await saved.text())
    for (const answer of ['Petit', 'Moyen', 'Moyen']) {
      const res = await fetch(server.base + '/api/party/rsvp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ firstName: 'Al', presence: 'yes', answers: { qsize: answer } }) })
      assert.equal(res.status, 200, await res.text())
    }
    const stored = await state(server)
    assert.deepEqual(stored.answers, ['Petit', 'Moyen', 'Moyen'])
    await server.stop()

    server = await startServer({ dataDir, migrationsDir: withIds })
    const applied = await state(server)
    const ids = applied.form[0].optionIds
    assert.equal(new Set(ids).size, 2)
    assert.deepEqual(applied.form[0].options, ['Petit', 'Moyen'])
    assert.deepEqual(applied.answers, [ids[0], ids[1], ids[1]])
    assert.deepEqual(applied.updated, stored.updated, 'a reply keeps the date of its last change')
    await server.stop()

    migrate(dataDir, withIds, 'down', '1')
    server = await startServer({ dataDir, migrationsDir: before })
    const reverted = await state(server)
    assert.equal(reverted.form[0].optionIds, undefined)
    assert.deepEqual(reverted.answers, ['Petit', 'Moyen', 'Moyen'])
    assert.deepEqual(reverted.updated, stored.updated)
    await server.stop()

    server = await startServer({ dataDir, migrationsDir: withIds })
    const again = await state(server)
    assert.deepEqual(again.answers.map((id) => again.form[0].optionIds.indexOf(id)), [0, 1, 1], 'reverted to texts, then applied again')
  })
})

function clientOf(server) {
  const call = async (method, path, { body, form, cookie, token = server.token, headers = {} } = {}) => {
    const all = { ...headers }
    if (token) all.Authorization = token
    if (cookie) all.Cookie = cookie
    if (body !== undefined) all['Content-Type'] = 'application/json'
    const res = await fetch(server.base + path, { method, headers: all, body: form ?? (body === undefined ? undefined : JSON.stringify(body)) })
    const text = await res.text()
    let json = null
    try {
      json = JSON.parse(text)
    } catch {}
    assert.ok(res.status < 300, `${method} ${path}: ${res.status} ${text}`)
    return { json, text }
  }
  const all = async (collection) => (await call('GET', `/api/collections/${collection}/records?perPage=500${['site', 'access'].includes(collection) ? '' : '&sort=created'}`)).json.items
  return { call, all }
}

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

/**
 * A party as the version that shipped `schema` left it: written through the bare record API, with no hooks, because
 * today's hooks refuse the French ids that version stored.
 */
async function oldParty(dataDir, schema) {
  const hasAnswers = schema >= '1797600000'
  const server = await startServer({ dataDir, hooksDir: tempDir(), migrationsDir: migrationsUpTo(schema, true) })
  const { call, all } = clientOf(server)
  const [site] = await all('site')
  const config = {
    ...site.config,
    lang: 'fr',
    person: { name: 'Mia', pronoun: 'elle', birthYear: 1996, age: 30 },
    eras: [{ id: 'ado', title: 'Lycée', years: '2010' }, { id: 'soiree', title: '', years: '' }],
    games: { tape: true, attrape: false, memory: true, quiz: true, habille: true },
    hostRecord: { tape: 42, attrape: null },
    texts: {
      fr: { 'merci.lead': '{prenom} est ravie.', 'game.tape.title': 'Tape {prenom}', 'share.title': 'Les {age} ans de {prenom}' },
      en: { 'merci.lead': '{prenom} is delighted.', 'game.attrape.title': 'Catch {prenom}' },
    },
    eventDate: '2027-04-17T17:00:00.000Z',
    venueName: 'La Grange',
    ...(schema < '1797700000' ? { parking: 'Rue Basse', bring: '' } : { infoItems: [{ title: 'Parking', text: 'Rue Basse' }] }),
    rsvp: { maybe: true, maybeDeadline: '', form: [{ kind: 'question', id: 'qsize', type: 'choice', label: 'Taille ?', options: ['Petit', 'Moyen'], comingOnly: false }] },
  }
  const hero = new FormData()
  hero.append('config', JSON.stringify(config))
  hero.append('hero', new Blob([png], { type: 'image/png' }), 'hero.png')
  await call('PATCH', `/api/collections/site/records/${site.id}`, { form: hero })
  if (schema >= '1797200000') await call('PATCH', `/api/collections/access/records/${(await all('access'))[0].id}`, { body: { code: 'Confetti 42' } })
  const replies = [
    { firstName: 'Ana', presence: 'oui', guests: 1, guestNames: 'Tom', song: 'Wannabe', token: 'a'.repeat(32), ...(hasAnswers ? { answers: { qsize: 'Moyen' }, artist: 'Spice Girls' } : {}) },
    { firstName: 'Ben', presence: 'peut', token: 'b'.repeat(32), ...(hasAnswers ? { answers: { qsize: 'Petit' } } : {}) },
    { firstName: 'Cleo', presence: 'non', message: 'Désolée !', token: 'c'.repeat(32) },
  ]
  for (const body of replies) await call('POST', '/api/collections/rsvps/records', { body })
  for (const [status, era] of [['approved', 'ado'], [schema >= '1797500000' ? 'kept' : 'pending', 'soiree']]) {
    const form = new FormData()
    form.append('image', new Blob([png], { type: 'image/png' }), 'p.png')
    form.append('status', status)
    form.append('era', era)
    form.append('caption', `${era} ${status}`)
    await call('POST', '/api/collections/photos/records', { form })
  }
  for (const [game, score] of [['tape', 42], ['attrape', 300]]) await call('POST', '/api/collections/scores/records', { body: { game, name: 'Lou', score } })
  const state = { replies: await all('rsvps'), photos: await all('photos'), scores: await all('scores'), site: (await all('site'))[0], settings: (await call('GET', '/api/settings')).json }
  await server.stop()
  return state
}

async function assertUpgraded(t, server, before, schema) {
  const { call, all } = clientOf(server)
  const hasAnswers = schema >= '1797600000'
  const replies = await all('rsvps')
  assert.deepEqual(replies.map((r) => [r.firstName, r.presence, r.guests, r.guestNames, r.song, r.message, r.lang]), [
    ['Ana', 'yes', 1, 'Tom', 'Wannabe', '', ''],
    ['Ben', 'maybe', 0, '', '', '', ''],
    ['Cleo', 'no', 0, '', '', 'Désolée !', ''],
  ])
  assert.deepEqual(replies.map((r) => [r.created, r.updated]), before.replies.map((r) => [r.created, r.updated]), 'a reply keeps the dates of its last change')

  const config = (await all('site'))[0].config
  const [question] = config.rsvp.form
  assert.deepEqual(question.options, ['Petit', 'Moyen'])
  assert.equal(new Set(question.optionIds).size, 2)
  if (hasAnswers) {
    assert.deepEqual(replies.map((r) => r.answers?.qsize), [question.optionIds[1], question.optionIds[0], undefined])
    assert.equal(replies[0].artist, 'Spice Girls')
  }
  assert.equal(config.person.pronoun, 'she')
  assert.deepEqual(config.eras.map((era) => [era.id, era.title]), [['teen', 'Lycée'], ['party', '']])
  assert.deepEqual(config.games, { bonk: true, catch: false, memory: true, quiz: true, dressUp: true })
  assert.deepEqual(config.hostRecord, { bonk: 42, catch: null })
  assert.deepEqual(config.texts, {
    fr: { 'thanks.lead': '{prenom} est ravie.', 'game.bonk.title': 'Tape {prenom}', 'share.title': 'Les {age} ans de {prenom}' },
    en: { 'thanks.lead': '{prenom} is delighted.', 'game.catch.title': 'Catch {prenom}' },
  })
  assert.deepEqual(config.infoItems, [{ title: 'Parking', text: 'Rue Basse' }])
  assert.equal('parking' in config, false)

  const photos = await all('photos')
  assert.deepEqual(photos.map((p) => [p.era, p.status, p.image, p.created]), before.photos.map((p, i) => [['teen', 'party'][i], p.status, p.image, p.created]))
  const scores = await all('scores')
  assert.deepEqual(scores.map((s) => [s.game, s.score, s.created]), before.scores.map((s, i) => [['bonk', 'catch'][i], s.score, s.created]))

  const access = (await all('access'))[0]
  assert.equal(access.published, true, 'a party that already ran stays open')
  const rules = Object.fromEntries((await call('GET', '/api/settings')).json.rateLimits.rules.map((rule) => [rule.label, rule.maxRequests]))
  assert.deepEqual([rules['/api/'], rules['photos:create'], rules['GET /api/files/']], [600, 60, 1000])

  const code = schema >= '1797200000' ? 'Confetti 42' : ''
  let cookie
  if (code) {
    const entered = await fetch(server.base + '/api/party/access', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) })
    assert.equal(entered.status, 200)
    cookie = entered.headers.getSetCookie().find((line) => line.startsWith('party_access=')).split(';')[0]
  }
  const guest = { token: null, cookie }
  const mine = await call('GET', '/api/party/rsvp/mine', { ...guest, headers: { 'X-Reply-Token': 'a'.repeat(32) } })
  assert.equal(mine.json.presence, 'yes', 'the link a guest got before the upgrade still opens their reply')
  const shown = (await call('GET', '/api/collections/photos/records', guest)).json.items
  assert.deepEqual(shown.map((p) => p.era), ['teen'])
  const file = await fetch(`${server.base}/api/files/photos/${shown[0].id}/${shown[0].image}?thumb=480x0`, { headers: cookie ? { Cookie: cookie } : {} })
  assert.equal(file.status, 200)
  const board = (await call('GET', '/api/collections/scores/records?filter=game%3D%22bonk%22', guest)).json.items
  assert.deepEqual(board.map((s) => s.score), [42])
  if (siteExpected) {
    // Behind a code the share preview shows the entry screen's title: a link preview never holds the cookie.
    assert.match((await call('GET', '/', guest)).text, code ? /<title>Une fête se prépare<\/title>/ : /<title>Les 30 ans de Mia<\/title>/)
  } else {
    t.diagnostic('share page not checked: web/ is not built')
  }
  return { replies, config, photos, scores }
}

describe('a party made by an earlier version', () => {
  // The first schema, and the one of the first commit of this repository: every later migration that rewrites data
  // (eras, info items, English ids, option ids, the published flag, the rate limits) runs on it.
  for (const schema of ['1797000000_init.js', '1797900000_organizers_sso_signup.js']) {
    it(`keeps its replies, photos, scores and texts through every later migration, from ${schema}`, async (t) => {
      const dataDir = tempDir()
      const before = await oldParty(dataDir, schema)
      const server = await startServer({ dataDir })
      await assertUpgraded(t, server, before, schema)
    })
  }

  it('gets its data back in the earlier shape when every later migration is reverted', async () => {
    const schema = '1797900000_organizers_sso_signup.js'
    const dataDir = tempDir()
    const before = await oldParty(dataDir, schema)
    await (await startServer({ dataDir })).stop()
    const later = readdirSync(allMigrations).filter((name) => name > schema).length
    migrate(dataDir, allMigrations, 'down', String(later))
    const server = await startServer({ dataDir, hooksDir: tempDir(), migrationsDir: migrationsUpTo(schema, true) })
    const { call, all } = clientOf(server)
    assert.deepEqual(await all('rsvps'), before.replies)
    assert.deepEqual(await all('photos'), before.photos)
    assert.deepEqual(await all('scores'), before.scores)
    assert.deepEqual((await all('site'))[0].config, before.site.config)
    assert.deepEqual((await call('GET', '/api/settings')).json.rateLimits, before.settings.rateLimits)
  })
})
