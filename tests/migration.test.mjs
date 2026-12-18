// Migrations applied to a database that already holds a party's form and its replies, then reverted.
import { after, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { bin, cleanUp, root, startServer, tempDir } from './helpers.mjs'

after(cleanUp)

function migrate(dataDir, ...args) {
  const run = spawnSync(bin, ['migrate', ...args, '--dir', dataDir, '--migrationsDir', join(root, 'pb', 'pb_migrations')], { encoding: 'utf8', input: 'y\n' })
  assert.equal(run.status, 0, run.stdout + run.stderr)
}

describe('option ids', () => {
  it('gives ids to the options of a form in use and moves its answers to them, both ways', async () => {
    const dataDir = tempDir()
    const question = { kind: 'question', id: 'qsize', type: 'choice', label: 'Taille ?', options: ['Petit', 'Moyen'], comingOnly: false, tr: { en: { options: ['Small', 'Medium'] } } }
    const state = async (server) => {
      const get = async (path) => (await fetch(server.base + path, { headers: { Authorization: server.token } })).json()
      const site = (await get('/api/collections/site/records')).items[0]
      const replies = (await get('/api/collections/rsvps/records?sort=created')).items
      return { site, form: site.config.rsvp.form, answers: replies.map((reply) => reply.answers.qsize) }
    }

    // Without ids, the server stores an answer as its text: the state every database was in before the migration.
    let server = await startServer({ dataDir })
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
    assert.deepEqual((await state(server)).answers, ['Petit', 'Moyen', 'Moyen'])
    server.stop()
    migrate(dataDir, 'down', '1')

    server = await startServer({ dataDir })
    const after = await state(server)
    const ids = after.form[0].optionIds
    assert.equal(new Set(ids).size, 2)
    assert.deepEqual(after.form[0].options, ['Petit', 'Moyen'])
    assert.deepEqual(after.answers, [ids[0], ids[1], ids[1]])
    server.stop()

    migrate(dataDir, 'down', '1')
    migrate(dataDir, 'up')
    server = await startServer({ dataDir })
    const again = await state(server)
    assert.deepEqual(again.answers.map((id) => again.form[0].optionIds.indexOf(id)), [0, 1, 1], 'reverted to texts, then applied again')
  })
})
