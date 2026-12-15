// The restore procedure of docs/deploy.md: unzip a backup into an empty data folder and start on it. Separate from
// api.test.mjs because it needs two servers of its own.
import { after, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const bin = process.env.PB_BIN || join(root, 'pb', 'pocketbase')
const admin = { email: 'admin@example.test', password: 'not-a-real-password-1' }
const cleanup = []

after(() => {
  for (const step of cleanup.reverse()) step()
})

function freePort() {
  return new Promise((done) => {
    const s = createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address()
      s.close(() => done(port))
    })
  })
}

function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), 'pinata-backup-'))
  cleanup.push(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

async function startServer(dataDir) {
  const dirs = ['--dir', dataDir, '--hooksDir', join(root, 'pb', 'pb_hooks'), '--migrationsDir', join(root, 'pb', 'pb_migrations')]
  const upsert = spawnSync(bin, ['superuser', 'upsert', admin.email, admin.password, ...dirs], { encoding: 'utf8' })
  assert.equal(upsert.status, 0, upsert.stderr)
  const base = `http://127.0.0.1:${await freePort()}`
  const env = { ...process.env, APP_URL: '', SMTP_HOST: '', OIDC_ISSUER: '', BACKUP_CRON: '' }
  const server = spawn(bin, ['serve', '--http', base.slice(7), '--hooksWatch=false', '--automigrate=false', ...dirs], { env, stdio: ['ignore', 'pipe', 'pipe'] })
  let output = ''
  for (const stream of [server.stdout, server.stderr]) stream.on('data', (chunk) => (output += chunk))
  cleanup.push(() => server.kill())
  let up = false
  for (let i = 0; i < 100 && !up; i++) {
    try {
      up = (await fetch(base + '/api/health')).ok
    } catch {}
    if (!up) await new Promise((r) => setTimeout(r, 100))
  }
  assert.ok(up, `PocketBase did not start within 10 s:\n${output}`)
  const auth = await fetch(base + '/api/collections/_superusers/auth-with-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identity: admin.email, password: admin.password }),
  })
  assert.equal(auth.status, 200)
  return { base, token: (await auth.json()).token, stop: () => server.kill() }
}

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

describe('backups', () => {
  it('restores the data and the files by unzipping a backup into an empty data folder', async () => {
    assert.ok(existsSync(bin), `PocketBase binary not found at ${bin} (set PB_BIN)`)
    const first = await startServer(tempDir())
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
    first.stop()

    const restoredDir = tempDir()
    const unzip = spawnSync('unzip', ['-q', archive, '-d', restoredDir], { encoding: 'utf8' })
    assert.equal(unzip.status, 0, unzip.stderr)
    const second = await startServer(restoredDir)
    const back = (await (await fetch(second.base + '/api/collections/site/records', { headers: { Authorization: second.token } })).json()).items[0]
    assert.equal(back.config.person.name, 'Restored Mia')
    assert.equal(back.hero, hero)
    assert.equal((await fetch(`${second.base}/api/files/site/${back.id}/${hero}`)).status, 200)
  })
})
