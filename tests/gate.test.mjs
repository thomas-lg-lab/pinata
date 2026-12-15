// Settings read at start (PARTY_DISABLE_ADMIN_UI, PARTY_GATE_MAX_FAILURES): each check runs a server of its own,
// apart from api.test.mjs whose server keeps the defaults.
import { after, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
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

async function startServer(extraEnv) {
  const dataDir = mkdtempSync(join(tmpdir(), 'pinata-gate-'))
  cleanup.push(() => rmSync(dataDir, { recursive: true, force: true }))
  const dirs = ['--dir', dataDir, '--hooksDir', join(root, 'pb', 'pb_hooks'), '--migrationsDir', join(root, 'pb', 'pb_migrations')]
  const upsert = spawnSync(bin, ['superuser', 'upsert', admin.email, admin.password, ...dirs], { encoding: 'utf8' })
  assert.equal(upsert.status, 0, upsert.stderr)
  const base = `http://127.0.0.1:${await freePort()}`
  const env = { ...process.env, APP_URL: '', SMTP_HOST: '', OIDC_ISSUER: '', BACKUP_CRON: '', ...extraEnv }
  const server = spawn(bin, ['serve', '--http', base.slice(7), '--hooksWatch=false', '--automigrate=false', ...dirs], { env, stdio: 'ignore' })
  cleanup.push(() => server.kill())
  let up = false
  for (let i = 0; i < 100 && !up; i++) {
    try {
      up = (await fetch(base + '/api/health')).ok
    } catch {}
    if (!up) await new Promise((r) => setTimeout(r, 100))
  }
  assert.ok(up, 'PocketBase did not start within 10 s')
  return base
}

const post = (base, path, body) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

describe('gate settings', () => {
  it('closes the superuser API along with the admin pages when PARTY_DISABLE_ADMIN_UI=1', async () => {
    const base = await startServer({ PARTY_DISABLE_ADMIN_UI: '1' })
    assert.equal((await fetch(base + '/_/')).status, 404)
    assert.equal((await post(base, '/api/collections/_superusers/auth-with-password', { identity: admin.email, password: admin.password })).status, 404)
    assert.equal((await fetch(base + '/api/health')).status, 200)
  })

  it('makes every attempt wait once too many wrong codes were sent, the right one included', async () => {
    const base = await startServer({ PARTY_GATE_MAX_FAILURES: '3' })
    const auth = await (await post(base, '/api/collections/_superusers/auth-with-password', { identity: admin.email, password: admin.password })).json()
    const access = (await (await fetch(base + '/api/collections/access/records', { headers: { Authorization: auth.token } })).json()).items[0]
    const set = await fetch(`${base}/api/collections/access/records/${access.id}`, { method: 'PATCH', headers: { Authorization: auth.token, 'Content-Type': 'application/json' }, body: JSON.stringify({ code: 'Confetti 42' }) })
    assert.equal(set.status, 200)
    for (let i = 0; i < 3; i++) assert.equal((await post(base, '/api/party/access', { code: 'wrong guess' })).status, 400)
    const blocked = await post(base, '/api/party/access', { code: 'Confetti 42' })
    assert.equal(blocked.status, 429)
    assert.match((await blocked.json()).message, /Trop d’essais/)
  })
})
