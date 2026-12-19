// A throwaway PocketBase for the test files that need servers of their own (settings read at start, restores).
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

export const root = resolve(import.meta.dirname, '..')
export const bin = process.env.PB_BIN || join(root, 'pb', 'pocketbase')
export const admin = { email: 'admin@example.test', password: 'not-a-real-password-1' }

/**
 * Whether the tests that need the built site (`npm run build` in web/) run. A missing build skips them locally, with the
 * reason; in CI it must not turn them into skips nobody reads, so they run and fail.
 */
export const siteExpected = existsSync(join(root, 'pb', 'pb_public', 'index.html')) || !!process.env.CI
export const withSite = siteExpected ? {} : { skip: 'web/ is not built: run `npm run build` in web/' }

/** A small JPEG that carries an EXIF block, as a phone's photo does. */
export const jpegWithExif = Buffer.from('/9j/4AAQSkZJRgABAQAASABIAAD/4QBMRXhpZgAATU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAA6ABAAMAAAABAAEAAKACAAQAAAABAAAAQKADAAQAAAABAAAAMAAAAAD/7QA4UGhvdG9zaG9wIDMuMAA4QklNBAQAAAAAAAA4QklNBCUAAAAAABDUHYzZjwCyBOmACZjs+EJ+/8AAEQgAMABAAwEiAAIRAQMRAf/EAB8AAAEFAQEBAQEBAAAAAAAAAAABAgMEBQYHCAkKC//EALUQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+v/EAB8BAAMBAQEBAQEBAQEAAAAAAAABAgMEBQYHCAkKC//EALURAAIBAgQEAwQHBQQEAAECdwABAgMRBAUhMQYSQVEHYXETIjKBCBRCkaGxwQkjM1LwFWJy0QoWJDThJfEXGBkaJicoKSo1Njc4OTpDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoKDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uLj5OXm5+jp6vLz9PX29/j5+v/bAEMABAQEBAQEBgQEBgkGBgYJDAkJCQkMDwwMDAwMDxIPDw8PDw8SEhISEhISEhUVFRUVFRkZGRkZHBwcHBwcHBwcHP/bAEMBBAUFBwcHDAcHDB0UEBQdHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHf/dAAQABP/aAAwDAQACEQMRAD8A+N4rL2rTisvatyKy9q04rL2r9Vq4zzPKwGP2MSKy9q04rL2rbisvatSKy9q8qrjPM/QMBj9jDisvatOKy6cVuRWXTitOKy9q8mrjPM/QMBj9jDisvatOKy9q3IrLpxWnFZe1eVVxnmfoGAx+x//Q8VisunFacVl7VuRWXtWnFZdOK+gq4zzPyfAY/bUxIrL2rTisvatuKy9q1IrL2ryquM8z9AwGP21MOKy9q04rLpxW5FZe1acVl7V5NXGeZ+gYDH7amHFZe1acVl04rcisunFacVj7V5VXGeZ+gYDH7an/0acVl04rTisvatyKy9q04rL2ryquM8z+ZMBj9tTDisvatOKy9q3IrL2rUisvavKq4zzP0DAY/bUw4rL2rTisunFbkVl7VpxWXtXk1cZ5n6BgMftqYcVl7VpxWXTityKy6cVpxWXtXlVcZ5n6BgMftqf/2Q==', 'base64')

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
