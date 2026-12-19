// A new install, closed to guests until an organizer opens it; an install that already ran, kept as it was across the
// migration that brought this in; and the backup taken before a pending migration. Each needs servers of its own.
import { after, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { admin, bin, cleanUp, root, startServer, tempDir } from './helpers.mjs'

after(cleanUp)

const allMigrations = join(root, 'pb', 'pb_migrations')
const PUBLISHED = '1798500000_access_published.js'
const ORGANIZER = { email: 'organizer@example.test', password: 'not-a-real-password-2' }

function migrationsBefore(last) {
  const dir = tempDir()
  for (const file of readdirSync(allMigrations).filter((name) => name < last)) copyFileSync(join(allMigrations, file), join(dir, file))
  return dir
}

/** Reverts every migration from `first` on, the later ones too. */
function migrateDown(dataDir, first) {
  const count = readdirSync(allMigrations).filter((name) => name >= first).length
  const run = spawnSync(bin, ['migrate', 'down', String(count), '--dir', dataDir, '--migrationsDir', allMigrations], { encoding: 'utf8', input: 'y\n' })
  assert.equal(run.status, 0, run.stdout + run.stderr)
}

const patch = (server, body) => ({ method: 'PATCH', headers: { Authorization: server.token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

function client(server) {
  const call = async (method, path, { token, cookie, body } = {}) => {
    const headers = {}
    if (token) headers.Authorization = token
    if (cookie) headers.Cookie = cookie
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    const res = await fetch(server.base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
    const text = await res.text()
    let data = null
    try {
      data = JSON.parse(text)
    } catch {}
    return { status: res.status, json: data, text, cookie: res.headers.getSetCookie().find((line) => line.startsWith('party_access='))?.split(';')[0] }
  }
  const access = async () => (await call('GET', '/api/collections/access/records', { token: server.token })).json.items[0]
  return { call, access }
}

/** What a guest gets, before and after entering `code`: the only behaviour an upgrade must leave as it was. */
async function guestView(server, code) {
  const { call } = client(server)
  const state = (await call('GET', '/api/party/access')).json
  const entered = code ? await call('POST', '/api/party/access', { body: { code } }) : null
  const reply = await call('POST', '/api/party/rsvp', { cookie: entered?.cookie, body: { firstName: 'Al', presence: 'yes' } })
  return { required: state.required, granted: state.granted, entered: entered?.status ?? null, reply: reply.status }
}

describe('a new install', () => {
  it('stays closed to guests, code or not, until an organizer opens it', async () => {
    const dataDir = tempDir()
    const server = await startServer({ dataDir, env: { PARTY_PASSWORD_LOGIN: '1', ORGANIZER_EMAILS: ORGANIZER.email } })
    const { call, access } = client(server)
    const state = (await call('GET', '/api/party/access')).json
    assert.equal(state.closed, true)
    assert.equal(state.granted, false)
    assert.equal(state.gate.fr.title, 'Ça se prépare…')
    assert.equal((await call('POST', '/api/party/rsvp', { body: { firstName: 'Al', presence: 'yes' } })).status, 403)
    assert.equal((await call('GET', '/api/collections/site/records')).status, 403)
    const entered = await call('POST', '/api/party/access', { body: { code: 'anything' } })
    assert.equal(entered.status, 403)
    assert.equal(entered.json.data.code.code, 'site_closed')
    assert.match((await call('GET', '/')).text, /<title>Ça se prépare…<\/title>/)
    assert.equal(existsSync(join(dataDir, 'backups')), false, 'nothing to back up on a new install')

    const created = await call('POST', '/api/collections/organizers/records', { token: server.token, body: { ...ORGANIZER, passwordConfirm: ORGANIZER.password, verified: true } })
    assert.equal(created.status, 200, created.text)
    const organizer = (await call('POST', '/api/collections/organizers/auth-with-password', { body: { identity: ORGANIZER.email, password: ORGANIZER.password } })).json.token
    const id = (await access()).id
    assert.notEqual((await call('PATCH', `/api/collections/access/records/${id}`, { body: { published: true } })).status, 200, 'a guest cannot open it')
    assert.equal((await call('PATCH', `/api/collections/access/records/${id}`, { token: organizer, body: { published: true, code: 'Confetti 42' } })).status, 200)
    assert.deepEqual(await guestView(server, 'Confetti 42'), { required: true, granted: false, entered: 200, reply: 200 })

    const guest = await call('POST', '/api/party/access', { body: { code: 'Confetti 42' } })
    assert.equal((await call('PATCH', `/api/collections/access/records/${id}`, { token: organizer, body: { published: false } })).status, 200)
    assert.equal((await call('GET', '/api/collections/site/records', { cookie: guest.cookie })).status, 403, 'closing again turns away guests who had the code')
    assert.equal((await call('GET', '/api/collections/site/records', { token: organizer })).status, 200, 'organizers still get in')
  })

  it('stays closed when its first start fails right after migrating', async () => {
    const dataDir = tempDir()
    const failing = tempDir()
    cpSync(join(root, 'pb', 'pb_hooks'), failing, { recursive: true })
    writeFileSync(join(failing, 'zz_fail.pb.js'), "onRecordUpdate(() => { throw new Error('disk full') }, 'access')\n")
    spawnSync(bin, ['superuser', 'upsert', admin.email, admin.password, '--dir', dataDir, '--hooksDir', failing, '--migrationsDir', allMigrations], { encoding: 'utf8' })
    const server = await startServer({ dataDir })
    assert.equal((await client(server).access()).published, false)
    assert.equal((await client(server).call('GET', '/api/party/access')).json.closed, true)
  })
})

describe('an install that already ran', () => {
  for (const code of ['', 'Confetti 42']) {
    it(`behaves as before after the migration and after reverting it, ${code ? 'with' : 'without'} an access code`, async () => {
      const dataDir = tempDir()
      const before = migrationsBefore(PUBLISHED)
      let server = await startServer({ dataDir, migrationsDir: before })
      const { access } = client(server)
      if (code) {
        const set = await fetch(`${server.base}/api/collections/access/records/${(await access()).id}`, patch(server, { code }))
        assert.equal(set.status, 200)
      }
      const expected = await guestView(server, code)
      assert.deepEqual(expected, { required: !!code, granted: !code, entered: code ? 200 : null, reply: 200 })
      await server.stop()

      server = await startServer({ dataDir })
      assert.equal((await client(server).access()).published, true)
      assert.deepEqual(await guestView(server, code), expected)
      await server.stop()

      migrateDown(dataDir, PUBLISHED)
      server = await startServer({ dataDir, migrationsDir: before })
      assert.equal((await client(server).access()).code, code)
      assert.deepEqual(await guestView(server, code), expected)
    })
  }

  for (const code of ['', 'Confetti 42']) {
    it(`keeps a closed site out of reach when the migration is reverted, ${code ? 'with' : 'without'} an access code`, async () => {
      const dataDir = tempDir()
      let server = await startServer({ dataDir })
      const { access } = client(server)
      assert.equal((await access()).published, false)
      if (code) {
        const set = await fetch(`${server.base}/api/collections/access/records/${(await access()).id}`, patch(server, { code }))
        assert.equal(set.status, 200)
      }
      await server.stop()

      migrateDown(dataDir, PUBLISHED)
      server = await startServer({ dataDir, migrationsDir: migrationsBefore(PUBLISHED) })
      assert.match((await client(server).access()).code, /^[a-z0-9]{12}$/)
      assert.deepEqual(await guestView(server, code), { required: true, granted: false, entered: code ? 400 : null, reply: 403 })
    })
  }
})

describe('upgrades', () => {
  it('backs up the data before applying a new migration, and keeps the last three of these backups', async () => {
    const dataDir = tempDir()
    const before = migrationsBefore(PUBLISHED)
    let server = await startServer({ dataDir, migrationsDir: before })
    const site = (await (await fetch(server.base + '/api/collections/site/records', { headers: { Authorization: server.token } })).json()).items[0]
    const saved = await fetch(`${server.base}/api/collections/site/records/${site.id}`, patch(server, { config: { ...site.config, person: { ...site.config.person, name: 'Before Mia' } } }))
    assert.equal(saved.status, 200)
    await server.stop()

    const backups = join(dataDir, 'backups')
    mkdirSync(backups)
    for (const n of [1, 2, 3, 4]) writeFileSync(join(backups, `pre_migration_2026010100000${n}.zip`), 'old')
    writeFileSync(join(backups, '@auto_pb_backup_pinata_20260101000000.zip'), 'nightly')
    server = await startServer({ dataDir })
    const kept = () => readdirSync(backups).filter((name) => name.endsWith('.zip')).sort()
    const afterUpgrade = kept()
    const newest = afterUpgrade.filter((name) => name.startsWith('pre_migration_')).pop()
    assert.deepEqual(afterUpgrade, ['@auto_pb_backup_pinata_20260101000000.zip', 'pre_migration_20260101000003.zip', 'pre_migration_20260101000004.zip', newest])
    assert.ok(newest > 'pre_migration_2026')
    await server.stop()

    server = await startServer({ dataDir })
    assert.deepEqual(kept(), afterUpgrade, 'no backup when nothing is left to apply')
    await server.stop()

    const restored = tempDir()
    const unzip = spawnSync('unzip', ['-q', join(backups, newest), '-d', restored], { encoding: 'utf8' })
    assert.equal(unzip.status, 0, unzip.stderr)
    server = await startServer({ dataDir: restored, migrationsDir: before })
    const back = await client(server).access()
    assert.equal('published' in back, false, 'the backup holds the data as it was before the migration')
    const backSite = (await (await fetch(server.base + '/api/collections/site/records', { headers: { Authorization: server.token } })).json()).items[0]
    assert.equal(backSite.config.person.name, 'Before Mia')
  })

  it('does not migrate when the backup fails, and says why', async () => {
    const dataDir = tempDir()
    const before = migrationsBefore(PUBLISHED)
    await (await startServer({ dataDir, migrationsDir: before })).stop()
    writeFileSync(join(dataDir, 'backups'), 'a file where the backups folder should be')
    const dirs = ['--dir', dataDir, '--hooksDir', join(root, 'pb', 'pb_hooks'), '--migrationsDir', allMigrations]
    const refused = spawnSync(bin, ['superuser', 'upsert', admin.email, admin.password, ...dirs], { encoding: 'utf8' })
    assert.notEqual(refused.status, 0)
    assert.match(refused.stdout + refused.stderr, /Could not back up the data before applying new migrations/)
    const server = await startServer({ dataDir, migrationsDir: before })
    assert.equal('published' in (await client(server).access()), false, 'the migration was not applied')
  })
})
