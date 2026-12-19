// A wrong environment variable must not stop the start: the feature it configures is turned off and the log names it.
import { after, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { cleanUp, openSite, root, startServer, tempDir } from './helpers.mjs'

after(cleanUp)

async function startWith(env, dataDir) {
  const server = await startServer({ env, dataDir })
  const settings = await (await fetch(server.base + '/api/settings', { headers: { Authorization: server.token } })).json()
  await server.stop()
  return { settings, log: server.output() }
}

describe('wrong environment variables', () => {
  it('starts without emails when SMTP_PORT is not a number', async () => {
    const { settings, log } = await startWith({ SMTP_HOST: 'smtp.example.test', SMTP_PORT: 'abc', SMTP_SENDER: 'party@example.test' })
    assert.equal(settings.smtp.enabled, false)
    assert.match(log, /ERROR SMTP_PORT is not a port number/)
  })

  it('starts without emails when SMTP_SENDER is missing', async () => {
    const { settings, log } = await startWith({ SMTP_HOST: 'smtp.example.test' })
    assert.equal(settings.smtp.enabled, false)
    assert.match(log, /ERROR SMTP_HOST is set without SMTP_SENDER/)
  })

  it('starts without emails when SMTP_SENDER is not an address', async () => {
    const { settings, log } = await startWith({ SMTP_HOST: 'smtp.example.test', SMTP_SENDER: 'not an address' })
    assert.equal(settings.smtp.enabled, false)
    assert.match(log, /ERROR SMTP_HOST or SMTP_SENDER was refused/)
    assert.equal(settings.meta.senderAddress, 'support@example.com')
  })

  it('starts without emails when SMTP_HOST is not a host name', async () => {
    const { settings, log } = await startWith({ SMTP_HOST: 'smtp example', SMTP_SENDER: 'party@example.test' })
    assert.equal(settings.smtp.enabled, false)
    assert.match(log, /ERROR SMTP_HOST or SMTP_SENDER was refused/)
  })

  it('turns off the emails of a previous start when a variable goes wrong', async () => {
    const dataDir = tempDir()
    const right = { SMTP_HOST: 'smtp.example.test', SMTP_SENDER: 'party@example.test' }
    assert.equal((await startWith(right, dataDir)).settings.smtp.enabled, true)
    const { settings, log } = await startWith({ ...right, SMTP_HOST: 'smtp example' }, dataDir)
    assert.deepEqual([settings.smtp.enabled, settings.smtp.host, settings.meta.senderAddress], [false, 'smtp.example.test', 'party@example.test'])
    assert.match(log, /ERROR SMTP_HOST or SMTP_SENDER was refused/)
  })

  it('reads a port followed by a comment, as an env file gives it', async () => {
    const { settings } = await startWith({ SMTP_HOST: ' smtp.example.test ', SMTP_PORT: '2525 # submission', SMTP_SENDER: 'party@example.test' })
    assert.deepEqual([settings.smtp.enabled, settings.smtp.host, settings.smtp.port], [true, 'smtp.example.test', 2525])
  })

  it('starts when APP_URL is not an address', async () => {
    const { log } = await startWith({ APP_URL: 'https://party example.test' })
    assert.match(log, /ERROR APP_URL is not a valid address/)
  })

  it('sends emails when the SMTP variables are right', async () => {
    const { settings } = await startWith({ SMTP_HOST: 'smtp.example.test', SMTP_PORT: '2525', SMTP_SENDER: 'party@example.test' })
    assert.deepEqual([settings.smtp.enabled, settings.smtp.port, settings.meta.senderAddress], [true, 2525, 'party@example.test'])
  })

  it('starts without automatic backups when BACKUP_CRON is not a schedule', async () => {
    const { settings, log } = await startWith({ BACKUP_CRON: 'nonsense', BACKUP_KEEP: '0' })
    assert.equal(settings.backups.cron, '')
    assert.match(log, /ERROR BACKUP_CRON is not a valid schedule/)
    assert.match(log, /WARNING BACKUP_KEEP is not a whole number above 0/)
  })

  it('counts the per-address ceiling on the address the proxy passes in TRUSTED_IP_HEADER', async () => {
    const server = await startServer({ env: { TRUSTED_IP_HEADER: 'X-Real-IP' } })
    await openSite(server)
    const enter = async (ip) => (await fetch(server.base + '/api/party/access', { method: 'POST', headers: { 'X-Real-IP': ip } })).status
    const statuses = []
    for (let i = 0; i < 101; i++) statuses.push(await enter('203.0.113.1'))
    assert.deepEqual(statuses, [...Array(100).fill(200), 429])
    assert.equal(await enter('203.0.113.2'), 200, 'another guest behind the same proxy')
    assert.doesNotMatch(server.output(), /TRUSTED_IP_HEADER is not set/)
  })

  it('lets a whole venue on one address enter the right code, and counts the wrong ones per address', async () => {
    const server = await startServer({ env: { TRUSTED_IP_HEADER: 'X-Real-IP' } })
    await openSite(server)
    const access = (await (await fetch(server.base + '/api/collections/access/records', { headers: { Authorization: server.token } })).json()).items[0]
    const set = await fetch(`${server.base}/api/collections/access/records/${access.id}`, { method: 'PATCH', headers: { Authorization: server.token, 'Content-Type': 'application/json' }, body: JSON.stringify({ code: 'Confetti 42' }) })
    assert.equal(set.status, 200)
    const enter = async (ip, code) => (await fetch(server.base + '/api/party/access', { method: 'POST', headers: { 'X-Real-IP': ip, 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) })).status
    const guests = []
    for (let i = 0; i < 30; i++) guests.push(await enter('203.0.113.1', 'Confetti 42'))
    assert.deepEqual(guests, Array(30).fill(200))
    const guesses = []
    for (let i = 0; i < 11; i++) guesses.push(await enter('203.0.113.1', 'wrong guess'))
    assert.deepEqual(guesses, [...Array(10).fill(400), 429])
    assert.equal(await enter('203.0.113.1', 'Confetti 42'), 429, 'the address waits, right code included')
    assert.equal(await enter('203.0.113.2', 'Confetti 42'), 200, 'another address is not held back')
    const burst = await Promise.all(Array.from({ length: 40 }, () => enter('203.0.113.3', 'wrong guess')))
    assert.equal(burst.filter((status) => status === 400).length, 10, 'guesses sent all at once are counted too')
  })

  it('says so when requests come through a proxy that TRUSTED_IP_HEADER does not name', async () => {
    const server = await startServer()
    await fetch(server.base + '/api/health', { headers: { 'X-Forwarded-For': '203.0.113.1' } })
    await fetch(server.base + '/api/health', { headers: { 'X-Forwarded-For': '203.0.113.1' } })
    assert.equal(server.output().match(/WARNING Requests come through a proxy but TRUSTED_IP_HEADER is not set/g).length, 1)
  })

  it('says so when the organizers list is empty or the address has no scheme', async () => {
    const { log } = await startWith({ ORGANIZER_EMAILS_FILE: join(tempDir(), 'missing'), APP_URL: 'party.example.test' })
    assert.match(log, /WARNING ORGANIZER_EMAILS is set but holds no address/)
    assert.match(log, /WARNING APP_URL has no https:\/\/ in front/)
  })
})

describe('/healthz', () => {
  it('fails when the hooks cannot load their texts', async () => {
    const hooksDir = join(tempDir(), 'pb_hooks')
    cpSync(join(root, 'pb', 'pb_hooks'), hooksDir, { recursive: true })
    rmSync(join(hooksDir, 'lib', 'i18n.js'))
    const server = await startServer({ hooksDir })
    const res = await fetch(server.base + '/healthz')
    assert.deepEqual([res.status, await res.text()], [503, 'unavailable'])
    assert.match(server.output(), /ERROR The server texts/)
  })
})
