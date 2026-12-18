// A wrong environment variable must not stop the start: the feature it configures is turned off and the log names it.
import { after, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { cleanUp, root, startServer, tempDir } from './helpers.mjs'

after(cleanUp)

async function startWith(env) {
  const server = await startServer({ env })
  const settings = await (await fetch(server.base + '/api/settings', { headers: { Authorization: server.token } })).json()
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
    assert.match(log, /ERROR The SMTP_\* variables were refused/)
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
    assert.equal((await fetch(server.base + '/healthz')).status, 503)
  })
})
