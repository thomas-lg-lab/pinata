// The restore procedure of docs/deploy.md: unzip a backup into an empty data folder and start on it. Separate from
// api.test.mjs because it needs two servers of its own.
import { after, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { bin, cleanUp, openSite, startServer, tempDir } from './helpers.mjs'

after(cleanUp)

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

describe('backups', () => {
  it('lets the PocketBase admin download a backup while the site is closed to guests', async () => {
    const { base, token } = await startServer()
    const made = await fetch(base + '/api/backups', { method: 'POST', headers: { Authorization: token, 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'closed_site.zip' }) })
    assert.equal(made.status, 204, await made.text())
    const fileToken = (await (await fetch(base + '/api/files/token', { method: 'POST', headers: { Authorization: token } })).json()).token
    assert.equal((await fetch(`${base}/api/backups/closed_site.zip?token=${fileToken}`)).status, 200)
    assert.equal((await fetch(`${base}/api/backups/closed_site.zip?token=not-a-token`)).status, 403)
  })

  it('restores the data and the files by unzipping a backup into an empty data folder', async () => {
    assert.ok(existsSync(bin), `PocketBase binary not found at ${bin} (set PB_BIN)`)
    const first = await startServer()
    await openSite(first)
    const auth = { Authorization: first.token }
    const site = (await (await fetch(first.base + '/api/collections/site/records', { headers: auth })).json()).items[0]
    const form = new FormData()
    form.append('config', JSON.stringify({ ...site.config, person: { ...site.config.person, name: 'Restored Mia' } }))
    form.append('hero', new Blob([png], { type: 'image/png' }), 'hero.png')
    const saved = await fetch(`${first.base}/api/collections/site/records/${site.id}`, { method: 'PATCH', headers: auth, body: form })
    assert.equal(saved.status, 200, await saved.clone().text())
    const hero = (await saved.json()).hero

    const made = await fetch(first.base + '/api/backups', { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'restore_test.zip' }) })
    assert.equal(made.status, 204, await made.text())
    const fileToken = (await (await fetch(first.base + '/api/files/token', { method: 'POST', headers: auth })).json()).token
    const zip = await fetch(`${first.base}/api/backups/restore_test.zip?token=${fileToken}`)
    assert.equal(zip.status, 200)
    const archive = join(tempDir(), 'backup.zip')
    writeFileSync(archive, Buffer.from(await zip.arrayBuffer()))
    await first.stop()

    const restoredDir = tempDir()
    const unzip = spawnSync('unzip', ['-q', archive, '-d', restoredDir], { encoding: 'utf8' })
    assert.equal(unzip.status, 0, unzip.stderr)
    const second = await startServer({ dataDir: restoredDir })
    const back = (await (await fetch(second.base + '/api/collections/site/records', { headers: { Authorization: second.token } })).json()).items[0]
    assert.equal(back.config.person.name, 'Restored Mia')
    assert.equal(back.hero, hero)
    assert.equal((await fetch(`${second.base}/api/files/site/${back.id}/${hero}`)).status, 200)
  })
})
