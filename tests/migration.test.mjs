// Migrations applied to a database that already holds a party's form and its replies, then reverted.
import { after, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { bin, cleanUp, root, startServer, tempDir } from './helpers.mjs'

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
