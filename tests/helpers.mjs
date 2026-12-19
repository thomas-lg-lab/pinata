// A throwaway PocketBase for the test files that need servers of their own (settings read at start, restores).
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

export const root = resolve(import.meta.dirname, '..')
export const bin = process.env.PB_BIN || join(root, 'pb', 'pocketbase')
export const admin = { email: 'admin@example.test', password: 'not-a-real-password-1' }

const cleanup = []

/** Call from the test file's after(): stops the servers and removes the folders made by this module. */
export async function cleanUp() {
  for (const step of cleanup.splice(0).reverse()) await step()
}

export function freePort() {
  return new Promise((done) => {
    const s = createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address()
      s.close(() => done(port))
    })
  })
}

export function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), 'pinata-test-'))
  cleanup.push(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

/**
 * Starts PocketBase on dataDir with a superuser. `token` is null when the superuser API is closed
 * (PARTY_DISABLE_ADMIN_UI=1).
 */
export async function startServer({ dataDir = tempDir(), hooksDir = join(root, 'pb', 'pb_hooks'), migrationsDir = join(root, 'pb', 'pb_migrations'), env = {} } = {}) {
  const dirs = ['--dir', dataDir, '--hooksDir', hooksDir, '--migrationsDir', migrationsDir]
  const upsert = spawnSync(bin, ['superuser', 'upsert', admin.email, admin.password, ...dirs], { encoding: 'utf8' })
  assert.equal(upsert.status, 0, upsert.stderr)
  const base = `http://127.0.0.1:${await freePort()}`
  const fullEnv = { ...process.env, APP_URL: '', SMTP_HOST: '', OIDC_ISSUER: '', BACKUP_CRON: '', ...env }
  const server = spawn(bin, ['serve', '--http', base.slice(7), '--publicDir', join(root, 'pb', 'pb_public'), '--indexFallback=false', '--hooksWatch=false', '--automigrate=false', ...dirs], { env: fullEnv, stdio: ['ignore', 'pipe', 'pipe'] })
  let output = ''
  for (const stream of [server.stdout, server.stderr]) stream.on('data', (chunk) => (output += chunk))
  // PocketBase still writes to its folder for a few ms after SIGTERM: a server or a migrate command started on the same
  // folder before it exits shares the database with it.
  const exited = new Promise((done) => server.once('exit', done))
  const stop = () => {
    server.kill()
    return exited
  }
  cleanup.push(stop)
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
  const token = auth.ok ? (await auth.json()).token : null
  return { base, token, output: () => output, stop }
}

/** A new install is closed to guests: tests that play a guest open it, as an organizer would. */
export async function openSite({ base, token }) {
  const access = (await (await fetch(base + '/api/collections/access/records', { headers: { Authorization: token } })).json()).items[0]
  const res = await fetch(`${base}/api/collections/access/records/${access.id}`, { method: 'PATCH', headers: { Authorization: token, 'Content-Type': 'application/json' }, body: JSON.stringify({ published: true }) })
  assert.equal(res.status, 200, await res.text())
}
