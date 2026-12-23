// End-to-end checks of the server rules and hooks, against a throwaway PocketBase.
// Run from the repo root: node --test tests/  (needs pb/pocketbase, or PB_BIN, and a built web/ for the share test)
import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { SECRET, jpegSegments, jpegSize, jpegWithMetadata, pngChunks, pngWithMetadata, webpChunks, webpWithMetadata } from './images.mjs'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, openSync, readdirSync, rmSync, writeFileSync, writeSync } from 'node:fs'
import { createServer } from 'node:net'
import { createServer as createHttpServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { jpegWithExif as jpeg, withSite } from './helpers.mjs'

const root = resolve(import.meta.dirname, '..')
const bin = process.env.PB_BIN || join(root, 'pb', 'pocketbase')
const dataDir = mkdtempSync(join(tmpdir(), 'pinata-test-'))
const admin = { email: 'admin@example.test', password: 'not-a-real-password-1' }
let base = ''
let server
let adminToken = ''
let idp
const organizerEmail = 'orga@example.test'
const emailsFile = join(dataDir, 'organizer-emails')
let nextUserInfo = {}
let serverOutput = ''

// A stand-in identity provider: enough OIDC for PocketBase to discover it, swap a code and read the user.
function startIdp(port) {
  const issuer = `http://127.0.0.1:${port}`
  idp = createHttpServer((req, res) => {
    const json = (body) => res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(body))
    if (req.url === '/.well-known/openid-configuration') {
      return json({ issuer, authorization_endpoint: issuer + '/authorize', token_endpoint: issuer + '/token', userinfo_endpoint: issuer + '/userinfo' })
    }
    if (req.url === '/token') return json({ access_token: 'test-access-token', token_type: 'Bearer', expires_in: 3600 })
    if (req.url === '/userinfo') return json(nextUserInfo)
    res.writeHead(404).end()
  }).listen(port, '127.0.0.1')
  return issuer
}

const freePort = () =>
  new Promise((ok) => {
    const s = createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address()
      s.close(() => ok(port))
    })
  })

async function api(method, path, { body, token, cookie, form, lang, headers: extra } = {}) {
  const headers = { ...extra }
  if (lang) headers['Accept-Language'] = lang
  if (token) headers.Authorization = token
  if (cookie) headers.Cookie = cookie
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const res = await fetch(base + path, { method, headers, body: form ?? (body === undefined ? undefined : JSON.stringify(body)) })
  const text = await res.text()
  let json = null
  try {
    json = JSON.parse(text)
  } catch {}
  return { status: res.status, json, text, headers: res.headers }
}

/** The Set-Cookie line of the access cookie; an answer also carries the device's cookie. */
function accessCookieOf(res) {
  return res.headers.getSetCookie().find((line) => line.startsWith('party_access=')) ?? ''
}

/**
 * Subscribes a realtime client to `topic`, runs `trigger`, and answers the subscription's status with the SSE text
 * received meanwhile. An absence is only waited for 500 ms: enough for a local broadcast, which takes a few ms.
 */
async function realtimeEvents({ token, cookie }, topic, trigger = async () => {}) {
  const stop = new AbortController()
  const stream = (await fetch(base + '/api/realtime', { signal: stop.signal })).body.getReader()
  let text = ''
  const reading = (async () => {
    try {
      for (let chunk = await stream.read(); !chunk.done; chunk = await stream.read()) text += new TextDecoder().decode(chunk.value)
    } catch {}
  })()
  const settle = async (done, ms) => {
    for (const end = Date.now() + ms; !done() && Date.now() < end; ) await new Promise((r) => setTimeout(r, 20))
  }
  try {
    await settle(() => /"clientId":"/.test(text), 5000)
    const clientId = /"clientId":"([^"]+)"/.exec(text)?.[1]
    assert.ok(clientId, 'the realtime connection gave no client id')
    const { status } = await api('POST', '/api/realtime', { token, cookie, body: { clientId, subscriptions: [topic] } })
    const from = text.length
    if (status === 204) {
      await trigger()
      await settle(() => text.length > from, 500)
    }
    return { status, text: text.slice(from) }
  } finally {
    stop.abort()
    await reading
  }
}

function ssoLogin(email) {
  nextUserInfo = { sub: email, email, email_verified: true, name: 'Orga' }
  return api('POST', '/api/collections/organizers/auth-with-oauth2', { body: { provider: 'oidc', code: 'test-code', codeVerifier: 'v'.repeat(43), redirectURL: 'http://127.0.0.1/redirect' } })
}

async function approvedPhoto() {
  const form = new FormData()
  form.append('image', new Blob([png], { type: 'image/png' }), 'live.png')
  form.append('status', 'approved')
  const res = await api('POST', '/api/collections/photos/records', { form, token: adminToken })
  assert.equal(res.status, 200, res.text)
  return res.json.id
}

async function siteRecord() {
  return (await api('GET', '/api/collections/site/records', { token: adminToken })).json.items[0]
}

async function patchConfig(patch) {
  const site = await siteRecord()
  const res = await api('PATCH', `/api/collections/site/records/${site.id}`, { token: adminToken, body: { config: { ...site.config, ...patch } } })
  assert.equal(res.status, 200, res.text)
}

async function setAppUrlSetting(appURL) {
  const res = await api('PATCH', '/api/settings', { token: adminToken, body: { meta: { appURL } } })
  assert.equal(res.status, 200, res.text)
}

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')

/** Runs `check` with a hero image and the given Application URL, then puts both back. */
async function withShareImage(appURL, check) {
  const site = await siteRecord()
  const form = new FormData()
  form.append('hero', new Blob([png], { type: 'image/png' }), 'hero.png')
  assert.equal((await api('PATCH', `/api/collections/site/records/${site.id}`, { token: adminToken, form })).status, 200)
  await setAppUrlSetting(appURL)
  try {
    await check()
  } finally {
    await setAppUrlSetting('http://localhost:8090')
    assert.equal((await api('PATCH', `/api/collections/site/records/${site.id}`, { token: adminToken, body: { hero: null } })).status, 200)
  }
}

async function setAccessCode(code) {
  const access = (await api('GET', '/api/collections/access/records', { token: adminToken })).json.items[0]
  const res = await api('PATCH', `/api/collections/access/records/${access.id}`, { token: adminToken, body: { code } })
  assert.equal(res.status, 200, res.text)
}

before(async () => {
  assert.ok(existsSync(bin), `PocketBase binary not found at ${bin} (set PB_BIN)`)
  const dirs = ['--dir', dataDir, '--hooksDir', join(root, 'pb', 'pb_hooks'), '--migrationsDir', join(root, 'pb', 'pb_migrations')]
  const upsert = spawnSync(bin, ['superuser', 'upsert', admin.email, admin.password, ...dirs], { encoding: 'utf8' })
  assert.equal(upsert.status, 0, upsert.stderr)
  const port = await freePort()
  base = `http://127.0.0.1:${port}`
  const issuer = startIdp(await freePort())
  writeFileSync(emailsFile, `${organizerEmail}\n`)
  const env = { ...process.env, APP_URL: '', PARTY_PASSWORD_LOGIN: '', ORGANIZER_EMAILS: '', ORGANIZER_EMAILS_FILE: emailsFile, OIDC_ISSUER: issuer, OIDC_CLIENT_ID: 'pinata', OIDC_CLIENT_SECRET: 'test-secret', OIDC_DISPLAY_NAME: 'Test SSO', SMTP_HOST: '', BACKUP_CRON: '0 3 * * *', BACKUP_KEEP: '5' }
  // PINATA_TEST_LOG=<file> keeps the server's detailed log, for debugging a failing test.
  const log = process.env.PINATA_TEST_LOG ? openSync(process.env.PINATA_TEST_LOG, 'w') : null
  const debug = process.env.PINATA_TEST_LOG ? ['--dev'] : []
  server = spawn(bin, ['serve', '--http', `127.0.0.1:${port}`, '--publicDir', join(root, 'pb', 'pb_public'), '--hooksWatch=false', '--automigrate=false', '--indexFallback=false', ...debug, ...dirs], { env, stdio: ['ignore', 'pipe', 'pipe'] })
  for (const stream of [server.stdout, server.stderr]) {
    stream.on('data', (chunk) => {
      serverOutput += chunk
      if (log !== null) writeSync(log, chunk)
    })
  }
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base + '/api/health')).ok) break
    } catch {}
    await new Promise((r) => setTimeout(r, 100))
  }
  const auth = await api('POST', '/api/collections/_superusers/auth-with-password', { body: { identity: admin.email, password: admin.password } })
  assert.equal(auth.status, 200, auth.text)
  adminToken = auth.json.token
  const access = (await api('GET', '/api/collections/access/records', { token: adminToken })).json.items[0]
  assert.equal(access.published, false, 'a new install starts closed to guests')
  assert.equal((await api('PATCH', `/api/collections/access/records/${access.id}`, { token: adminToken, body: { published: true } })).status, 200)
})

after(async () => {
  if (server && server.exitCode === null) {
    const exited = new Promise((done) => server.once('exit', done))
    server.kill()
    await exited
  }
  idp?.close()
  rmSync(dataDir, { recursive: true, force: true })
})

describe('accounts', () => {
  it('sends security headers', async () => {
    const res = await api('GET', '/api/health')
    assert.equal(res.status, 200)
    assert.match(res.headers.get('content-security-policy') ?? '', /default-src 'self'/)
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(res.headers.get('x-frame-options'), 'SAMEORIGIN')
  })

  it('applies the backup schedule from the environment', async () => {
    const settings = await api('GET', '/api/settings', { token: adminToken })
    assert.equal(settings.json.backups.cron, '0 3 * * *')
    assert.equal(settings.json.backups.cronMaxKeep, 5)
  })

  it('refuses sign-ups on the default users collection', async () => {
    const res = await api('POST', '/api/collections/users/records', { body: { email: 'x@example.test', password: 'abcdefgh12', passwordConfirm: 'abcdefgh12' } })
    assert.ok(res.status >= 400, res.text)
  })

  it('refuses organizer sign-ups and, by default, password login', async () => {
    const signup = await api('POST', '/api/collections/organizers/records', { body: { email: 'x@example.test', password: 'abcdefgh12', passwordConfirm: 'abcdefgh12' } })
    assert.ok(signup.status >= 400, signup.text)
    const methods = await api('GET', '/api/collections/organizers/auth-methods')
    assert.equal(methods.json.password.enabled, false)
  })

  it('discovers the SSO provider from the issuer', async () => {
    const methods = await api('GET', '/api/collections/organizers/auth-methods')
    assert.equal(methods.json.oauth2.enabled, true)
    assert.deepEqual(methods.json.oauth2.providers.map((p) => [p.name, p.displayName]), [['oidc', 'Test SSO']])
    assert.match(methods.json.oauth2.providers[0].authURL, /\/authorize\?/)
  })

  it('lets a listed organizer in through SSO, creating their account', async () => {
    const res = await ssoLogin(organizerEmail)
    assert.equal(res.status, 200, res.text)
    assert.equal(res.json.record.email, organizerEmail)
    assert.equal((await api('GET', '/api/collections/rsvps/records', { token: res.json.token })).status, 200)
  })

  it('turns away an SSO account that is not on the list', async () => {
    const res = await ssoLogin('stranger@example.test')
    assert.equal(res.status, 403, res.text)
  })

  describe('with password login on', () => {
    const password = 'not-a-real-password-2'
    let listed
    let unlisted

    const organizer = async (email) => {
      const found = await api('GET', `/api/collections/organizers/records?filter=${encodeURIComponent(`email = "${email}"`)}`, { token: adminToken })
      const body = { email, password, passwordConfirm: password }
      const res = found.json.items.length
        ? await api('PATCH', `/api/collections/organizers/records/${found.json.items[0].id}`, { token: adminToken, body })
        : await api('POST', '/api/collections/organizers/records', { token: adminToken, body })
      assert.equal(res.status, 200, res.text)
      return res.json
    }
    const passwordLogin = (identity, pass = password) =>
      api('POST', '/api/collections/organizers/auth-with-password', { body: { identity, password: pass } })

    before(async () => {
      const res = await api('PATCH', '/api/collections/organizers', { token: adminToken, body: { passwordAuth: { enabled: true } } })
      assert.equal(res.status, 200, res.text)
      listed = await organizer(organizerEmail)
      unlisted = await organizer('removed@example.test')
    })
    after(async () => {
      writeFileSync(emailsFile, `${organizerEmail}\n`)
      await api('DELETE', `/api/collections/organizers/records/${unlisted.id}`, { token: adminToken })
      await api('PATCH', '/api/collections/organizers', { token: adminToken, body: { passwordAuth: { enabled: false } } })
    })

    it('turns away a password login whose email is not on the list', async () => {
      assert.equal((await passwordLogin(unlisted.email)).status, 403)
      assert.equal((await passwordLogin(listed.email)).status, 200)
    })

    it('answers a wrong password the same way, listed or not', async () => {
      assert.equal((await passwordLogin(unlisted.email, 'wrong-password')).status, 400)
      assert.equal((await passwordLogin(listed.email, 'wrong-password')).status, 400)
    })

    it('stops refreshing the session of an organizer taken off the list', async () => {
      const { token } = (await passwordLogin(listed.email)).json
      assert.equal((await api('POST', '/api/collections/organizers/auth-refresh', { token })).status, 200)
      writeFileSync(emailsFile, 'someone-else@example.test\n')
      try {
        assert.equal((await api('POST', '/api/collections/organizers/auth-refresh', { token })).status, 401)
      } finally {
        writeFileSync(emailsFile, `${organizerEmail}\n`)
      }
    })
  })

  it('keeps replies and the access code away from guests', async () => {
    for (const collection of ['rsvps', 'access', 'organizers']) {
      const res = await api('GET', `/api/collections/${collection}/records`)
      assert.ok(res.status === 403 || res.json?.items?.length === 0, `${collection}: ${res.text}`)
    }
  })
})

describe('replies', () => {
  it('creates, reads and edits a reply through its token', async () => {
    const created = await api('POST', '/api/party/rsvp', { body: { firstName: 'Sam', contact: 'sam', presence: 'yes', guests: 1, song: 'Wannabe', lodging: true } })
    assert.equal(created.status, 200, created.text)
    const token = created.json.token
    assert.equal(token.length, 32)
    const read = await api('GET', '/api/party/rsvp/mine', { headers: { 'X-Reply-Token': token } })
    assert.equal(read.json.firstName, 'Sam')
    assert.equal(read.json.token, undefined)
    const edited = await api('PATCH', '/api/party/rsvp/mine', { headers: { 'X-Reply-Token': token }, body: { presence: 'no' } })
    assert.equal(edited.status, 200, edited.text)
    assert.equal(edited.json.song, '')
    assert.equal(edited.json.lodging, false)
    assert.equal(edited.json.guests, 0)
  })

  it('keeps reply tokens, addresses and successful requests out of the request log', async () => {
    const { token } = (await api('POST', '/api/party/rsvp', { body: { firstName: 'Lou', presence: 'yes' } })).json
    const mine = { headers: { 'X-Reply-Token': token } }
    assert.equal((await api('GET', '/api/party/rsvp/mine', mine)).status, 200)
    assert.equal((await api('PATCH', '/api/party/rsvp/mine', { ...mine, body: { presence: 'bogus' } })).status, 400)
    const logs = async () => (await api('GET', '/api/logs?perPage=500&sort=-created', { token: adminToken })).json.items
    let refused
    for (let i = 0; i < 50 && !refused; i++) {
      await new Promise((r) => setTimeout(r, 200))
      refused = (await logs()).find((entry) => entry.message === 'PATCH /api/party/rsvp/mine')
    }
    assert.ok(refused, 'the refused edit is logged')
    const all = JSON.stringify(await logs())
    assert.ok(!all.includes(token), 'the token is in the log')
    assert.ok(!all.includes('userIP') && !all.includes('remoteIP'), 'an address is in the log')
    assert.ok(!(await logs()).some((entry) => entry.data.status === 200), 'a successful request is in the log')
  })

  it('answers 404 to an unknown token', async () => {
    assert.equal((await api('GET', '/api/party/rsvp/mine', { headers: { 'X-Reply-Token': 'x'.repeat(32) } })).status, 404)
    assert.equal((await api('PATCH', '/api/party/rsvp/mine', { headers: { 'X-Reply-Token': 'short' }, body: { presence: 'yes' } })).status, 404)
    assert.equal((await api('GET', '/api/party/rsvp/mine')).status, 404)
  })

  it('pretends to accept a bot filling the honeypot, and stores nothing', async () => {
    const before = (await api('GET', '/api/collections/rsvps/records', { token: adminToken })).json.totalItems
    const res = await api('POST', '/api/party/rsvp', { body: { firstName: 'Bot', presence: 'yes', website: 'http://spam.example' } })
    assert.equal(res.status, 200)
    const after = (await api('GET', '/api/collections/rsvps/records', { token: adminToken })).json.totalItems
    assert.equal(after, before)
    assert.match(serverOutput, /WARNING A reply was dropped/)
  })

  it('forgets the names of the people a guest no longer brings', async () => {
    const created = await api('POST', '/api/party/rsvp', { body: { firstName: 'Noa', presence: 'yes', guests: 2, guestNames: 'Ana, Tom' } })
    const mine = { headers: { 'X-Reply-Token': created.json.token } }
    assert.equal((await api('GET', '/api/party/rsvp/mine', mine)).json.guestNames, 'Ana, Tom')
    const edited = await api('PATCH', '/api/party/rsvp/mine', { ...mine, body: { guests: 0 } })
    assert.deepEqual([edited.json.guests, edited.json.guestNames], [0, ''])
  })

  it('refuses "maybe" when organizers switched it off', async () => {
    await patchConfig({ rsvp: { maybe: false } })
    try {
      const res = await api('POST', '/api/party/rsvp', { body: { firstName: 'Jo', presence: 'maybe' } })
      assert.equal(res.status, 400)
      // The front shows a field error only: a bare message would give the guest a generic "it did not work".
      assert.equal(res.json.data.presence.code, 'maybe_closed')
      assert.equal(res.json.data.presence.message, res.json.message)
    } finally {
      await patchConfig({ rsvp: { maybe: true } })
    }
  })

  it('keeps only valid answers to questions that exist', async () => {
    const form = [
      { kind: 'question', id: 'qyes', type: 'yesno', label: 'Vegan?', options: [], comingOnly: false },
      { kind: 'question', id: 'qpick', type: 'choice', label: 'Shirt?', options: ['S', 'M'], comingOnly: false },
    ]
    await patchConfig({ rsvp: { maybe: true, form } })
    const res = await api('POST', '/api/party/rsvp', { body: { firstName: 'Al', presence: 'yes', answers: { qyes: true, qpick: 'XL', bogus: 'x' } } })
    const read = await api('GET', '/api/party/rsvp/mine', { headers: { 'X-Reply-Token': res.json.token } })
    assert.deepEqual(read.json.answers, { qyes: true })
  })

  it('keeps a choice answer when its option is renamed, and files one sent as a text under its option', async () => {
    const question = { kind: 'question', id: 'qsize', type: 'choice', label: 'Shirt?', options: ['S', 'M'], optionIds: ['os', 'om'], comingOnly: false, tr: { fr: { options: ['Petit', 'Moyen'] } } }
    await patchConfig({ rsvp: { maybe: true, form: [question] } })
    const stored = async (answer) => {
      const res = await api('POST', '/api/party/rsvp', { body: { firstName: 'Al', presence: 'yes', answers: { qsize: answer } } })
      return { headers: { 'X-Reply-Token': res.json.token } }
    }
    const read = async (mine) => (await api('GET', '/api/party/rsvp/mine', mine)).json.answers
    const byId = await stored('om')
    assert.deepEqual(await read(byId), { qsize: 'om' })
    assert.deepEqual(await read(await stored('S')), { qsize: 'os' })
    assert.deepEqual(await read(await stored('Moyen')), { qsize: 'om' })
    assert.deepEqual(await read(await stored('XL')), {})

    await patchConfig({ rsvp: { maybe: true, form: [{ ...question, options: ['S', 'Medium'] }] } })
    const edited = await api('PATCH', '/api/party/rsvp/mine', { ...byId, body: { diet: 'none', answers: await read(byId) } })
    assert.deepEqual(edited.json.answers, { qsize: 'om' })
  })

  it('refuses new options from a backstage that does not move their ids, and takes them from one that does', async () => {
    const question = { kind: 'question', id: 'qold', type: 'choice', label: 'Shirt?', options: ['S', 'M', 'L'], optionIds: ['os', 'om', 'ol'], comingOnly: false }
    await patchConfig({ rsvp: { maybe: true, form: [question] } })
    const save = async (headers, form) => {
      const site = await siteRecord()
      return api('PATCH', `/api/collections/site/records/${site.id}`, { token: adminToken, headers: { 'X-Site-Version': site.updated, ...headers }, body: { config: { ...site.config, rsvp: { maybe: true, form } } } })
    }
    const shifted = await save({}, [{ ...question, options: ['M', 'L', 'XL'] }])
    assert.equal(shifted.status, 409, shifted.text)
    assert.equal(shifted.json.data.config.code, 'backstage_outdated')
    assert.deepEqual((await siteRecord()).config.rsvp.form[0].options, ['S', 'M', 'L'])
    assert.equal((await save({}, [{ ...question, label: 'Shirt size?' }])).status, 200)
    assert.equal((await save({ 'X-Form-Option-Ids': '1' }, [{ ...question, options: ['M', 'L', 'XL'], optionIds: ['om', 'ol', 'oxl'] }])).status, 200)
  })

  it('refuses a form whose option ids are repeated or out of line with the options', async () => {
    const question = { kind: 'question', id: 'q', type: 'choice', label: 'Shirt?', options: ['S', 'M'], comingOnly: false }
    const site = await siteRecord()
    for (const optionIds of [['a', 'a'], ['a'], ['a', ''], 'ab']) {
      const res = await api('PATCH', `/api/collections/site/records/${site.id}`, { token: adminToken, body: { config: { ...site.config, rsvp: { maybe: true, form: [{ ...question, optionIds }] } } } })
      assert.equal(res.status, 400, JSON.stringify(optionIds))
      assert.equal(res.json.data.config.code, 'invalid_config_rsvp_form')
    }
  })
})


describe('guest uploads', () => {
  const photo = (status) => {
    const form = new FormData()
    form.append('image', new Blob([png], { type: 'image/png' }), 'p.png')
    form.append('status', status)
    return form
  }

  it('lets a guest propose a photo, which waits for review', async () => {
    const res = await api('POST', '/api/collections/photos/records', { form: photo('pending') })
    assert.equal(res.status, 200, res.text)
    const listed = await api('GET', '/api/collections/photos/records?perPage=500')
    assert.ok(!listed.json.items.some((item) => item.id === res.json.id))
  })

  it('refuses an image sent under a name that is not an image\'s', async () => {
    for (const name of ['p.html', 'p.svg']) {
      const form = new FormData()
      form.append('image', new Blob([png], { type: 'image/png' }), name)
      form.append('status', 'pending')
      const res = await api('POST', '/api/collections/photos/records', { form })
      assert.equal(res.status, 400, `${name}: ${res.text}`)
      assert.equal(res.json.data.image.code, 'validation_invalid_mime_type')
    }
  })

  it('keeps the thumbnails of a JPEG in JPEG', async () => {
    const form = new FormData()
    form.append('image', new Blob([jpeg], { type: 'image/jpeg' }), 'p.jpg')
    form.append('status', 'approved')
    const made = await api('POST', '/api/collections/photos/records', { form, token: adminToken })
    assert.equal(made.status, 200, made.text)
    const thumb = await fetch(`${base}/api/files/photos/${made.json.id}/${made.json.image}?thumb=480x0`)
    assert.equal(thumb.headers.get('content-type'), 'image/jpeg')
    await api('DELETE', `/api/collections/photos/records/${made.json.id}`, { token: adminToken })
  })

  it('serves the guests thumbnails without the metadata of a JPEG sent straight to the API', async () => {
    const form = new FormData()
    form.append('image', new Blob([jpeg], { type: 'image/jpeg' }), 'p.jpg')
    form.append('status', 'approved')
    const made = await api('POST', '/api/collections/photos/records', { form, token: adminToken })
    assert.equal(made.status, 200, made.text)
    const exif = (bytes) => bytes.includes(Buffer.from('Exif\0\0'))
    const file = async (query) => Buffer.from(await (await fetch(`${base}/api/files/photos/${made.json.id}/${made.json.image}${query}`)).arrayBuffer())
    assert.ok(exif(jpeg), 'the sample must carry EXIF for this test to mean anything')
    try {
      for (const thumb of ['480x0', '1200x0']) assert.ok(!exif(await file(`?thumb=${thumb}`)), thumb)
    } finally {
      await api('DELETE', `/api/collections/photos/records/${made.json.id}`, { token: adminToken })
    }
  })

  it('refuses a guest publishing a photo directly', async () => {
    const res = await api('POST', '/api/collections/photos/records', { form: photo('approved') })
    assert.ok(res.status >= 400, res.text)
  })

  it('refuses guest photos while sending or the gallery is switched off, not the organizers\' uploads', async () => {
    try {
      for (const pages of [{ gallery: true, photoUpload: false }, { gallery: false, photoUpload: true }]) {
        await patchConfig({ pages })
        const res = await api('POST', '/api/collections/photos/records', { form: photo('pending') })
        assert.equal(res.status, 403, res.text)
        assert.equal(res.json.data.image.code, 'photos_closed')
        const own = await api('POST', '/api/collections/photos/records', { form: photo('approved'), token: adminToken })
        assert.equal(own.status, 200, own.text)
      }
    } finally {
      await patchConfig({ pages: { gallery: true, photoUpload: true } })
    }
    assert.equal((await api('POST', '/api/collections/photos/records', { form: photo('pending') })).status, 200)
  })

  it('serves the file of a photo guests cannot see only to organizers holding a file token', async () => {
    const pending = (await api('POST', '/api/collections/photos/records', { form: photo('pending') })).json
    const approved = (await api('POST', '/api/collections/photos/records', { form: photo('approved'), token: adminToken })).json
    const file = (p, query = '') => api('GET', `/api/files/photos/${p.id}/${p.image}${query}`)
    assert.equal((await file(approved)).status, 200)
    assert.equal((await file(approved)).headers.get('cache-control'), 'private, max-age=86400')
    const shown = await api('GET', `/api/files/photos/${pending.id}/${pending.image}?token=${(await api('POST', '/api/files/token', { token: adminToken })).json.token}`)
    assert.deepEqual([shown.status, shown.headers.get('cache-control')], [200, 'no-cache'], 'a photo guests cannot see must not stay in a browser')
    assert.equal((await file(pending)).status, 404)
    assert.equal((await file(pending, '?thumb=480x0')).status, 404)
    assert.equal((await file(pending, `?token=${adminToken}`)).status, 404, 'an auth token is not a file token')
    const fileToken = (await api('POST', '/api/files/token', { token: adminToken })).json.token
    assert.equal((await file(pending, `?token=${fileToken}`)).status, 200)
    assert.equal((await file(pending, `?thumb=480x0&token=${fileToken}`)).status, 200)
    const rejected = await api('PATCH', `/api/collections/photos/records/${pending.id}`, { token: adminToken, body: { status: 'rejected' } })
    assert.equal(rejected.status, 200, rejected.text)
    assert.equal((await file(pending)).status, 404)
  })

  it('caps scores server-side', async () => {
    assert.equal((await api('POST', '/api/collections/scores/records', { body: { game: 'bonk', name: 'Ok', score: 12 } })).status, 200)
    assert.ok((await api('POST', '/api/collections/scores/records', { body: { game: 'bonk', name: 'Cheat', score: 9999 } })).status >= 400)
    assert.ok((await api('POST', '/api/collections/scores/records', { body: { game: 'bonk', name: 'Hide', score: 1, hidden: false } })).status >= 400)
  })
})

describe('image metadata', () => {
  const upload = (bytes, type, name, { status = 'approved', token } = {}) => {
    const form = new FormData()
    form.append('image', new Blob([bytes], { type }), name)
    form.append('status', status)
    return api('POST', '/api/collections/photos/records', { form, token })
  }
  const stored = async (record, query = '') => {
    const fileToken = (await api('POST', '/api/files/token', { token: adminToken })).json.token
    const res = await fetch(`${base}/api/files/${record.collectionName}/${record.id}/${record.image ?? record.hero}?token=${fileToken}${query}`)
    assert.equal(res.status, 200, `${query || 'original'}: ${res.status}`)
    return Buffer.from(await res.arrayBuffer())
  }
  const appSegments = (bytes) => jpegSegments(bytes).filter((s) => s.marker >= 0xe1 && s.marker <= 0xfe).map((s) => s.marker)
  const organizerToken = async () => (await ssoLogin(organizerEmail)).json.token
  const created = []
  after(async () => {
    for (const id of created) await api('DELETE', `/api/collections/photos/records/${id}`, { token: adminToken })
  })

  it('stores the JPEG a guest or an organizer sends straight to the API without its metadata', async () => {
    const sent = jpegWithMetadata()
    assert.ok(sent.includes(SECRET) && appSegments(sent).length > 0, 'the sample must carry metadata for this test to mean anything')
    for (const [who, token, status] of [['guest', undefined, 'pending'], ['organizer', await organizerToken(), 'approved']]) {
      const res = await upload(sent, 'image/jpeg', 'p.jpg', { status, token })
      assert.equal(res.status, 200, `${who}: ${res.text}`)
      created.push(res.json.id)
      const file = await stored(res.json)
      assert.ok(!file.includes(SECRET), `${who}: metadata left in the original`)
      assert.deepEqual(appSegments(file), [], who)
      assert.ok(file.subarray(-2).equals(Buffer.from([0xff, 0xd9])), `${who}: anything after the picture must go`)
      for (const thumb of ['480x0', '1200x0']) assert.ok(!(await stored(res.json, `&thumb=${thumb}`)).includes(SECRET), `${who} ${thumb}`)
    }
  })

  it('keeps only the orientation of a JPEG, which the thumbnails still follow', async () => {
    const res = await upload(jpegWithMetadata({ orientation: 6 }), 'image/jpeg', 'p.jpg', { token: adminToken })
    assert.equal(res.status, 200, res.text)
    created.push(res.json.id)
    const file = await stored(res.json)
    assert.ok(!file.includes(SECRET))
    const exif = jpegSegments(file).filter((s) => s.marker === 0xe1)
    assert.equal(exif.length, 1)
    assert.equal(exif[0].payload.toString('hex'), Buffer.from('Exif\0\0MM\0\x2a\0\0\0\x08\0\x01\x01\x12\0\x03\0\0\0\x01\0\x06\0\0\0\0\0\0', 'latin1').toString('hex'))
    assert.deepEqual(jpegSize(file), { width: 64, height: 48 })
    assert.deepEqual(jpegSize(await stored(res.json, '&thumb=480x0')), { width: 480, height: 640 }, 'a portrait taken sideways must stand up')
  })

  it('stores a JPEG without the thumbnail of its JFIF segment', async () => {
    const base = jpegWithMetadata()
    const app0End = 4 + base.readUInt16BE(4)
    const thumbnail = Buffer.alloc(2 * 2 * 3, 0x5a)
    const payload = Buffer.concat([base.subarray(6, app0End - 2), Buffer.from([2, 2]), thumbnail])
    const jfif = Buffer.concat([Buffer.from([0xff, 0xe0, 0, payload.length + 2]), payload])
    const res = await upload(Buffer.concat([base.subarray(0, 2), jfif, base.subarray(app0End)]), 'image/jpeg', 'p.jpg', { token: adminToken })
    assert.equal(res.status, 200, res.text)
    created.push(res.json.id)
    const file = await stored(res.json)
    assert.ok(!file.includes(thumbnail))
    assert.ok(jpegSegments(file)[0].payload.equals(Buffer.concat([base.subarray(6, app0End - 2), Buffer.from([0, 0])])))
  })

  it('stores PNG and WebP files without their metadata', async () => {
    const token = await organizerToken()
    const png = await upload(pngWithMetadata(), 'image/png', 'p.png', { token })
    assert.equal(png.status, 200, png.text)
    created.push(png.json.id)
    assert.ok(pngChunks(pngWithMetadata()).includes('eXIf'))
    assert.deepEqual(pngChunks(await stored(png.json)), ['IHDR', 'IDAT', 'IEND'])
    assert.ok((await stored(png.json, '&thumb=480x0')).length > 0)
    const webp = await upload(webpWithMetadata(), 'image/webp', 'p.webp', { token })
    assert.equal(webp.status, 200, webp.text)
    created.push(webp.json.id)
    assert.deepEqual(webpChunks(webpWithMetadata()).types, ['VP8X', 'VP8L', 'EXIF', 'XMP '])
    const file = await stored(webp.json)
    assert.deepEqual(webpChunks(file), { riffSize: file.length - 8, types: ['VP8X', 'VP8L'], flags: 0 })
    assert.ok(!file.includes(SECRET))
    assert.ok((await stored(webp.json, '&thumb=480x0')).length > 0)
  })

  it('stores the site\'s images without their metadata', async () => {
    const site = await siteRecord()
    const form = new FormData()
    form.append('hero', new Blob([jpegWithMetadata()], { type: 'image/jpeg' }), 'hero.jpg')
    form.append('face', new Blob([pngWithMetadata()], { type: 'image/png' }), 'face.png')
    const res = await api('PATCH', `/api/collections/site/records/${site.id}`, { token: await organizerToken(), form })
    assert.equal(res.status, 200, res.text)
    try {
      const hero = await stored(res.json)
      assert.ok(!hero.includes(SECRET))
      assert.deepEqual(appSegments(hero), [])
      assert.ok((await stored(res.json, '&thumb=800x0')).length > 0)
      const face = Buffer.from(await (await fetch(`${base}/api/files/site/${site.id}/${res.json.face}`)).arrayBuffer())
      assert.deepEqual(pngChunks(face), ['IHDR', 'IDAT', 'IEND'])
    } finally {
      assert.equal((await api('PATCH', `/api/collections/site/records/${site.id}`, { token: adminToken, body: { hero: null, face: null } })).status, 200)
    }
  })

  it('refuses an image whose structure cannot be followed to its end', async () => {
    const before = (await api('GET', '/api/collections/photos/records?perPage=500', { token: adminToken })).json.totalItems
    for (const { bytes, type, name } of [{ bytes: jpegWithMetadata().subarray(0, 900), type: 'image/jpeg', name: 'p.jpg' }, { bytes: pngWithMetadata().subarray(0, 60), type: 'image/png', name: 'p.png' }, { bytes: webpWithMetadata().subarray(0, 40), type: 'image/webp', name: 'p.webp' }]) {
      const res = await upload(bytes, type, name, { status: 'pending' })
      assert.equal(res.status, 400, `${name}: ${res.text}`)
      assert.equal(res.json.data.image.code, 'validation_invalid_mime_type', name)
    }
    assert.equal((await api('GET', '/api/collections/photos/records?perPage=500', { token: adminToken })).json.totalItems, before)
  })
})

// Superusers skip every rule, so the matrix acts as a guest and as an organizer signed in through SSO.
describe('collection rules', () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')
  const photoForm = (status) => {
    const form = new FormData()
    form.append('image', new Blob([png], { type: 'image/png' }), 'p.png')
    form.append('status', status)
    return form
  }
  // A failed create rule answers 400 with no field error; a 400 with one is a validation error, not a refusal.
  const refused = (res, what) =>
    assert.ok(res.status === 403 || res.status === 404 || (res.status === 400 && Object.keys(res.json?.data ?? {}).length === 0), `${what}: ${res.status} ${res.text}`)
  const invalid = (res, what) => assert.ok(res.status === 400 && Object.keys(res.json?.data ?? {}).length > 0, `${what}: ${res.status} ${res.text}`)
  const ids = (res) => res.json.items.map((i) => i.id).sort()
  let orga = ''
  let reply
  let pending
  let approved
  let hidden
  let shown

  before(async () => {
    const login = await ssoLogin(organizerEmail)
    assert.equal(login.status, 200, login.text)
    orga = login.json.token
    const created = await api('POST', '/api/party/rsvp', { body: { firstName: 'Matrix', presence: 'yes' } })
    reply = (await api('GET', `/api/collections/rsvps/records?filter=${encodeURIComponent(`firstName = "Matrix"`)}`, { token: adminToken })).json.items[0]
    assert.ok(created.json.token && reply)
    pending = (await api('POST', '/api/collections/photos/records', { form: photoForm('pending') })).json
    approved = (await api('POST', '/api/collections/photos/records', { form: photoForm('approved'), token: adminToken })).json
    shown = (await api('POST', '/api/collections/scores/records', { body: { game: 'catch', name: 'Shown', score: 3 } })).json
    hidden = (await api('POST', '/api/collections/scores/records', { token: adminToken, body: { game: 'catch', name: 'Hidden', score: 4, hidden: true } })).json
  })

  it('lets a guest read only the public records', async () => {
    assert.equal((await api('GET', '/api/collections/site/records')).json.items.length, 1)
    const photos = ids(await api('GET', '/api/collections/photos/records'))
    assert.ok(photos.includes(approved.id) && !photos.includes(pending.id))
    refused(await api('GET', `/api/collections/photos/records/${pending.id}`), 'view a pending photo')
    const scores = ids(await api('GET', '/api/collections/scores/records?perPage=500'))
    assert.ok(scores.includes(shown.id) && !scores.includes(hidden.id))
    refused(await api('GET', `/api/collections/scores/records/${hidden.id}`), 'view a hidden score')
    for (const collection of ['rsvps', 'access', 'organizers', 'users']) {
      const res = await api('GET', `/api/collections/${collection}/records`)
      assert.ok(res.status === 403 || res.json?.items?.length === 0, `list ${collection}: ${res.text}`)
    }
    refused(await api('GET', `/api/collections/rsvps/records/${reply.id}`), 'view a reply')
  })

  it('refuses every guest write but proposing a photo and posting a score', async () => {
    const site = await siteRecord()
    refused(await api('PATCH', `/api/collections/site/records/${site.id}`, { body: { config: site.config } }), 'edit the site')
    refused(await api('POST', '/api/collections/rsvps/records', { body: { firstName: 'Direct', presence: 'yes' } }), 'reply around the hook')
    refused(await api('PATCH', `/api/collections/rsvps/records/${reply.id}`, { body: { firstName: 'Changed' } }), 'edit a reply by id')
    refused(await api('DELETE', `/api/collections/rsvps/records/${reply.id}`), 'delete a reply')
    refused(await api('PATCH', `/api/collections/photos/records/${pending.id}`, { body: { status: 'approved' } }), 'approve a photo')
    refused(await api('DELETE', `/api/collections/photos/records/${approved.id}`), 'delete a photo')
    refused(await api('PATCH', `/api/collections/scores/records/${hidden.id}`, { body: { hidden: false } }), 'unhide a score')
    refused(await api('DELETE', `/api/collections/scores/records/${shown.id}`), 'delete a score')
    const access = (await api('GET', '/api/collections/access/records', { token: adminToken })).json.items[0]
    refused(await api('PATCH', `/api/collections/access/records/${access.id}`, { body: { code: 'mine' } }), 'change the access code')
    refused(await api('POST', '/api/collections/organizers/records', { body: { email: 'me@example.test', password: 'pw-pw-pw-pw', passwordConfirm: 'pw-pw-pw-pw' } }), 'create an organizer')
    assert.equal((await api('GET', `/api/collections/rsvps/records/${reply.id}`, { token: adminToken })).json.firstName, 'Matrix')
    assert.equal((await api('GET', `/api/collections/photos/records/${pending.id}`, { token: adminToken })).json.status, 'pending')
    assert.equal((await api('GET', `/api/collections/scores/records/${hidden.id}`, { token: adminToken })).json.hidden, true)
  })

  it('caps each game\'s score and refuses other games', async () => {
    const post = (game, score) => api('POST', '/api/collections/scores/records', { body: { game, name: 'Cap', score } })
    assert.equal((await post('bonk', 150)).status, 200)
    refused(await post('bonk', 151), 'bonk over 150')
    assert.equal((await post('catch', 400)).status, 200)
    refused(await post('catch', 401), 'catch over 400')
    invalid(await post('catch', -1), 'a negative score')
    refused(await post('dressUp', 1), 'a game without scores')
  })

  it('stops trusting an organizer taken off the list, before their token expires', async () => {
    const fileToken = (await api('POST', '/api/files/token', { token: orga })).json.token
    const pendingFile = () => api('GET', `/api/files/photos/${pending.id}/${pending.image}?token=${fileToken}`)
    assert.equal((await pendingFile()).status, 200)
    writeFileSync(emailsFile, 'someone-else@example.test\n')
    try {
      assert.equal((await pendingFile()).status, 404)
    } finally {
      writeFileSync(emailsFile, `${organizerEmail}\n`)
    }
  })

  it('lets an organizer manage everything but the site and access records\' existence', async () => {
    const site = await siteRecord()
    const pending = (await api('POST', '/api/collections/photos/records', { form: photoForm('pending') })).json
    const hidden = (await api('POST', '/api/collections/scores/records', { token: adminToken, body: { game: 'catch', name: 'Hidden', score: 4, hidden: true } })).json
    assert.equal((await api('PATCH', `/api/collections/site/records/${site.id}`, { token: orga, body: { config: site.config } })).status, 200)
    refused(await api('DELETE', `/api/collections/site/records/${site.id}`, { token: orga }), 'delete the site')
    assert.ok(ids(await api('GET', '/api/collections/rsvps/records?perPage=500', { token: orga })).includes(reply.id))
    assert.equal((await api('PATCH', `/api/collections/rsvps/records/${reply.id}`, { token: orga, body: { lastName: 'Checked' } })).status, 200)
    assert.ok(ids(await api('GET', '/api/collections/photos/records?perPage=500', { token: orga })).includes(pending.id))
    assert.equal((await api('PATCH', `/api/collections/photos/records/${pending.id}`, { token: orga, body: { status: 'rejected' } })).status, 200)
    assert.ok(ids(await api('GET', '/api/collections/scores/records?perPage=500', { token: orga })).includes(hidden.id))
    assert.equal((await api('DELETE', `/api/collections/scores/records/${hidden.id}`, { token: orga })).status, 204)
    const access = await api('GET', '/api/collections/access/records', { token: orga })
    assert.equal(access.json.items.length, 1)
    refused(await api('DELETE', `/api/collections/access/records/${access.json.items[0].id}`, { token: orga }), 'delete the access record')
    const organizers = await api('GET', '/api/collections/organizers/records', { token: orga })
    assert.deepEqual(organizers.json.items.map((o) => o.email), [organizerEmail])
    refused(await api('POST', '/api/collections/organizers/records', { token: orga, body: { email: 'friend@example.test', password: 'pw-pw-pw-pw', passwordConfirm: 'pw-pw-pw-pw' } }), 'add an organizer')
  })
})

describe('access code', () => {
  before(() => setAccessCode('Confetti 42'))
  after(() => setAccessCode(''))

  it('closes the API to guests until they enter the code', async () => {
    const closed = await api('GET', '/api/collections/photos/records')
    assert.equal(closed.status, 403)
    assert.equal(closed.json.data.access, 'required')
    const state = await api('GET', '/api/party/access')
    assert.equal(state.json.required, true)
    assert.equal(state.json.granted, false)
    assert.equal((await api('POST', '/api/party/rsvp', { body: { firstName: 'X', presence: 'yes' } })).status, 403)
  })

  it('closes every collection, file and party route, and only those', async () => {
    const photo = (await api('GET', `/api/collections/photos/records/${await approvedPhoto()}`, { token: adminToken })).json
    const site = await siteRecord()
    const closed = [
      ...['site', 'photos', 'scores', 'rsvps', 'access', 'organizers', 'users'].map((c) => ['GET', `/api/collections/${c}/records`]),
      ['GET', `/api/files/${photo.collectionId}/${photo.id}/${photo.image}`],
      ['GET', `/api/collections/site/records/${site.id}`],
      ['POST', '/api/collections/scores/records'],
      ['POST', '/api/collections/photos/records'],
      ['GET', '/api/party/rsvp/mine'],
      ['GET', '/api/party/calendar.ics'],
      ['GET', '/api/collections'],
    ]
    for (const [method, path] of closed) {
      const res = await api(method, path, method === 'POST' ? { body: {} } : {})
      assert.equal(res.status, 403, `${method} ${path}: ${res.text}`)
    }
    for (const path of ['/api/health', '/api/party/access', '/api/collections/organizers/auth-methods']) {
      assert.equal((await api('GET', path)).status, 200, path)
    }
  })

  it('rejects a wrong code and accepts the right one whatever the case and spaces', async () => {
    assert.equal((await api('POST', '/api/party/access', { body: { code: 'nope' } })).status, 400)
    const ok = await api('POST', '/api/party/access', { body: { code: 'confetti42' } })
    assert.equal(ok.status, 200)
    const setCookie = accessCookieOf(ok)
    assert.match(setCookie, /party_access=/)
    assert.match(setCookie, /HttpOnly/i)
    const cookie = setCookie.split(';')[0]
    assert.equal((await api('GET', '/api/collections/photos/records', { cookie })).status, 200)
  })

  it('revokes every access when the code changes', async () => {
    const ok = await api('POST', '/api/party/access', { body: { code: 'confetti 42' } })
    const cookie = accessCookieOf(ok).split(';')[0]
    await setAccessCode('another one')
    assert.equal((await api('GET', '/api/collections/photos/records', { cookie })).status, 403)
    await setAccessCode('Confetti 42')
    assert.equal((await api('GET', '/api/collections/photos/records', { cookie })).status, 403, 'putting the old code back must not revive its cookies')
  })

  it('refuses a new code shorter than 6 characters, spaces not counted', async () => {
    const access = (await api('GET', '/api/collections/access/records', { token: adminToken })).json.items[0]
    const short = await api('PATCH', `/api/collections/access/records/${access.id}`, { token: adminToken, lang: 'fr', body: { code: 'ab c d' } })
    assert.equal(short.status, 400, short.text)
    assert.equal(short.json.data.code.code, 'code_too_short')
    assert.match(short.json.data.code.message, /au moins 6 caractères/)
    const inEnglish = await api('PATCH', `/api/collections/access/records/${access.id}`, { token: adminToken, lang: 'en', body: { code: 'ab c d' } })
    assert.match(inEnglish.json.data.code.message, /at least 6 characters/, 'an organizer reads the backstage in a language guests are not offered')
    assert.equal((await api('PATCH', `/api/collections/access/records/${access.id}`, { token: adminToken, body: { code: 'ab cdef' } })).status, 200)
    await setAccessCode('Confetti 42')
    const created = await api('POST', '/api/collections/access/records', { token: adminToken, body: { code: 'abc', salt: 's'.repeat(40) } })
    assert.equal(created.status, 400, created.text)
    assert.equal(created.json.data.code.code, 'code_too_short')
  })

  it('answers /healthz without the code', async () => {
    const res = await api('GET', '/healthz')
    assert.equal(res.status, 200, res.text)
  })

  it('lets an organizer’s browser load images without the code, and closes the gate once they leave the list', async () => {
    const login = await ssoLogin(organizerEmail)
    const { token } = login.json
    assert.equal((await api('GET', '/api/collections/photos/records', { token })).status, 200)
    const setCookie = login.headers.getSetCookie().find((line) => line.startsWith('party_organizer_files=')) ?? ''
    assert.match(setCookie, /HttpOnly/i)
    assert.match(setCookie, /Path=\/api\/files\//i)
    const cookie = setCookie.split(';')[0]
    const photo = (await api('GET', `/api/collections/photos/records/${await approvedPhoto()}`, { token: adminToken })).json
    const image = () => api('GET', `/api/files/${photo.collectionId}/${photo.id}/${photo.image}?thumb=480x0`, { cookie })
    assert.equal((await image()).status, 200, 'an image')
    assert.equal((await api('GET', '/api/collections/photos/records', { cookie })).status, 403, 'the rest of the API')
    const form = new FormData()
    form.append('image', new Blob([png], { type: 'image/png' }), 'waiting.png')
    form.append('status', 'pending')
    const pending = (await api('POST', '/api/collections/photos/records', { form, token: adminToken })).json
    assert.equal((await api('GET', `/api/files/${pending.collectionId}/${pending.id}/${pending.image}`, { cookie })).status, 404, 'a photo awaiting review, without a file token')
    assert.equal((await api('GET', `/api/files/${photo.collectionId}/${photo.id}/${photo.image}`, { cookie: `party_organizer_files=${adminToken}x` })).status, 403, 'a forged cookie')
    writeFileSync(emailsFile, 'someone-else@example.test\n')
    try {
      assert.equal((await api('GET', '/api/collections/photos/records', { token })).status, 403)
      assert.equal((await image()).status, 403, 'an image')
    } finally {
      writeFileSync(emailsFile, `${organizerEmail}\n`)
    }
  })

  it('leaves an organizer taken off the list the rights of a guest who has the code', async () => {
    const { token } = (await ssoLogin(organizerEmail)).json
    const [{ code }] = (await api('GET', '/api/collections/access/records', { token: adminToken })).json.items
    const entered = await api('POST', '/api/party/access', { body: { code } })
    const cookie = accessCookieOf(entered).split(';')[0]
    const site = await siteRecord()
    const asBoth = (method, path, body) => api(method, path, { token, cookie, body })
    const made = await api('POST', '/api/collections/rsvps/records', { token: adminToken, body: { firstName: 'Listed', presence: 'yes' } })
    assert.equal(made.status, 200, made.text)
    assert.ok((await asBoth('GET', '/api/collections/rsvps/records')).json.items.length > 0, 'an organizer on the list reads replies')
    const touch = () => api('PATCH', `/api/collections/rsvps/records/${made.json.id}`, { token: adminToken, body: { firstName: 'Listed again' } })
    assert.match((await realtimeEvents({ token, cookie }, 'rsvps', touch)).text, /Listed again/, 'an organizer on the list sees replies live')
    const removedWhileConnected = await realtimeEvents({ token, cookie }, 'rsvps', async () => {
      writeFileSync(emailsFile, 'someone-else@example.test\n')
      await touch()
    })
    writeFileSync(emailsFile, 'someone-else@example.test\n')
    try {
      assert.deepEqual(removedWhileConnected, { status: 204, text: '' }, 'a connection opened before the removal')
      assert.equal((await asBoth('GET', '/api/collections/photos/records')).status, 200, 'still a guest')
      assert.equal((await asBoth('GET', '/api/collections/rsvps/records')).json.items.length, 0, 'replies')
      assert.equal((await asBoth('GET', '/api/collections/access/records')).json.items.length, 0, 'the access code')
      assert.equal((await asBoth('PATCH', `/api/collections/site/records/${site.id}`, { config: site.config })).status, 404, 'the site')
      assert.equal((await asBoth('POST', '/api/files/token')).status, 401, 'a file token')
      const rename = () => api('PATCH', `/api/collections/rsvps/records/${made.json.id}`, { token: adminToken, body: { firstName: 'Renamed' } })
      assert.equal((await realtimeEvents({ token, cookie }, 'rsvps', rename)).text, '', 'live replies on a new connection')
      assert.equal((await asBoth('POST', '/api/collections/organizers/auth-refresh')).status, 401, 'a refreshed session')
    } finally {
      writeFileSync(emailsFile, `${organizerEmail}\n`)
      await api('DELETE', `/api/collections/rsvps/records/${made.json.id}`, { token: adminToken })
    }
  })

  it('refuses a live subscription without the code, the old login popup channel included', async () => {
    for (const topic of ['photos', 'site', '@oauth2', '@oauth2site']) assert.equal((await realtimeEvents({}, topic)).status, 403, topic)
  })

  it('lets a guest with the code subscribe to what they may read, and to nothing more', async () => {
    const cookie = accessCookieOf(await api('POST', '/api/party/access', { body: { code: 'Confetti 42' } }))
    assert.equal((await realtimeEvents({ cookie }, 'photos')).status, 204)
    const made = await api('POST', '/api/party/rsvp', { cookie, body: { firstName: 'Quiet', presence: 'yes' } })
    const rename = () => api('PATCH', `/api/collections/rsvps/records/${made.json.id}`, { token: adminToken, body: { firstName: 'Loud' } })
    assert.equal((await realtimeEvents({ cookie }, 'rsvps', rename)).text, '', 'replies stay for organizers')
    await api('DELETE', `/api/collections/rsvps/records/${made.json.id}`, { token: adminToken })
  })

  it('stops live photos to guests when the site closes or its code changes, not to organizers', async () => {
    const [access] = (await api('GET', '/api/collections/access/records', { token: adminToken })).json.items
    const setAccess = async (body) => assert.equal((await api('PATCH', `/api/collections/access/records/${access.id}`, { token: adminToken, body })).status, 200)
    const guest = { cookie: accessCookieOf(await api('POST', '/api/party/access', { body: { code: 'Confetti 42' } })).split(';')[0] }
    const organizer = { token: (await ssoLogin(organizerEmail)).json.token }
    const made = []
    const approve = (change) => async () => {
      await change()
      made.push(await approvedPhoto())
    }
    const live = async (who, change) => (await realtimeEvents(who, 'photos', approve(change))).text
    try {
      assert.match(await live(guest, () => {}), /live/, 'a guest with the code sees approved photos live')
      assert.match(await live(guest, () => setAccess({ published: true })), /live/, 'a save that changes nothing keeps them')
      assert.equal(await live(guest, () => setAccess({ published: false })), '', 'closing the site')
      assert.match(await live(organizer, () => {}), /live/, 'an organizer while the site is closed')
      await setAccess({ published: true })
      assert.equal(await live(guest, () => setAccess({ code: 'Confetti 42 bis' })), '', 'a new code')
      assert.match(await live(organizer, () => setAccess({ code: 'Confetti 42' })), /live/, 'an organizer through a code change')
    } finally {
      await setAccess({ published: true, code: 'Confetti 42' })
      for (const id of made) await api('DELETE', `/api/collections/photos/records/${id}`, { token: adminToken })
    }
  })

  it('keeps guests in when an organizer sends a salt of their own', async () => {
    const [access] = (await api('GET', '/api/collections/access/records', { token: adminToken })).json.items
    const entered = await api('POST', '/api/party/access', { body: { code: access.code } })
    const cookie = accessCookieOf(entered).split(';')[0]
    const { token } = (await ssoLogin(organizerEmail)).json
    assert.equal((await api('PATCH', `/api/collections/access/records/${access.id}`, { token, body: { salt: 'chosen-by-an-organizer' } })).status, 200)
    assert.equal((await api('GET', '/api/collections/photos/records', { cookie })).status, 200)
  })

  it('shows only the theme colours before the code', async () => {
    const site = await siteRecord()
    const theme = { ...site.config.theme, ground: '#101010', note: 'not a colour' }
    const saved = await api('PATCH', `/api/collections/site/records/${site.id}`, { token: adminToken, body: { config: { ...site.config, theme } } })
    assert.equal(saved.status, 200, saved.text)
    try {
      const shown = (await api('GET', '/api/party/access')).json.theme
      assert.equal(shown.ground, '#101010')
      assert.equal('note' in shown, false)
    } finally {
      await api('PATCH', `/api/collections/site/records/${site.id}`, { token: adminToken, body: { config: site.config } })
    }
  })

  it('lets organizers through without the code', async () => {
    assert.equal((await api('GET', '/api/collections/rsvps/records', { token: adminToken })).status, 200)
  })

  it('hides the party details from the share preview', withSite, async () => {
    await patchConfig({ person: { name: 'Mia', age: 30, birthYear: 1997, pronoun: 'she' }, texts: {} })
    // With a hero and a public address, the gate is the only reason left for the image to be missing.
    await withShareImage('https://party.example.test', async () => {
      const page = await api('GET', '/')
      assert.equal(page.status, 200)
      assert.doesNotMatch(page.text, /Mia/)
      assert.doesNotMatch(page.text, /og:image/)
    })
  })

  it('marks the access cookie Secure when the site address is https', async () => {
    await setAppUrlSetting('https://party.example.test')
    try {
      const ok = await api('POST', '/api/party/access', { body: { code: 'Confetti 42' } })
      assert.equal(ok.status, 200, ok.text)
      assert.match(accessCookieOf(ok), /;\s*Secure/i)
    } finally {
      await setAppUrlSetting('http://localhost:8090')
    }
  })
})

describe('access record missing', () => {
  let previous
  let photo
  let liveAfterDelete

  before(async () => {
    const access = (await api('GET', '/api/collections/access/records', { token: adminToken })).json.items[0]
    previous = access
    const guest = { cookie: accessCookieOf(await api('POST', '/api/party/access', { body: { code: access.code } })).split(';')[0] }
    liveAfterDelete = await realtimeEvents(guest, 'photos', async () => {
      assert.equal((await api('DELETE', `/api/collections/access/records/${access.id}`, { token: adminToken })).status, 204)
      photo = await approvedPhoto()
    })
  })
  after(async () => {
    const res = await api('POST', '/api/collections/access/records', { token: adminToken, body: { code: previous.code, salt: 's'.repeat(40), published: true } })
    assert.equal(res.status, 200, res.text)
    if (photo) await api('DELETE', `/api/collections/photos/records/${photo}`, { token: adminToken })
  })

  it('stops live photos to a guest who had entered the code', () => {
    assert.deepEqual(liveAfterDelete, { status: 204, text: '' })
  })

  it('keeps the API closed to guests rather than opening it', async () => {
    const closed = await api('GET', '/api/collections/photos/records')
    assert.equal(closed.status, 403, closed.text)
    const state = await api('GET', '/api/party/access')
    assert.equal(state.json.required, true)
    assert.equal(state.json.granted, false)
    const refused = await api('POST', '/api/party/access', { body: { code: 'anything' } })
    assert.equal(refused.status, 403)
    assert.equal(refused.json.data.code.code, 'access_unavailable')
  })

  it('still lets organizers in', async () => {
    assert.equal((await api('GET', '/api/collections/photos/records', { token: adminToken })).status, 200)
  })
})

describe('site config', () => {
  it('refuses a save merged into a version another save has replaced since', async () => {
    const site = await siteRecord()
    const save = (version, quotes) =>
      api('PATCH', `/api/collections/site/records/${site.id}`, { token: adminToken, lang: 'fr', headers: { 'X-Site-Version': version }, body: { config: { ...site.config, quotes } } })
    const first = await save(site.updated, ['first'])
    assert.equal(first.status, 200, first.text)
    const late = await save(site.updated, ['second'])
    assert.equal(late.status, 409, late.text)
    assert.equal(late.json.data.config.code, 'site_changed')
    assert.match(late.json.data.config.message, /Un autre organisateur/)
    assert.deepEqual((await siteRecord()).config.quotes, ['first'])
    assert.equal((await save(first.json.updated, site.config.quotes ?? [])).status, 200)
  })

  it('refuses a config that would stop the site from loading, and keeps the saved one', async () => {
    const site = await siteRecord()
    const broken = [null, [], 'text', { theme: 'pink' }, { langs: 'fr' }, { eventDate: 12 }, { rsvp: { form: {} } }]
    const brokenInside = [{ langs: [42] }, { quotes: [{}] }, { program: ['10:00'] }, { rsvp: { form: [null] } }, { eras: ['early'] }, { person: { name: 5 } }]
    for (const config of [...broken, ...brokenInside.map((patch) => ({ ...site.config, ...patch }))]) {
      const res = await api('PATCH', `/api/collections/site/records/${site.id}`, { token: adminToken, lang: 'fr', body: { config } })
      assert.equal(res.status, 400, `${JSON.stringify(config)}: ${res.text}`)
      assert.equal(res.json.data.config.message, 'Ces réglages sont invalides : rien n’a été enregistré.')
    }
    assert.deepEqual((await siteRecord()).config, site.config)
    assert.equal((await api('GET', '/api/party/access')).status, 200)
  })

  it('accepts a config with missing keys, which the site fills in', async () => {
    const site = await siteRecord()
    const res = await api('PATCH', `/api/collections/site/records/${site.id}`, { token: adminToken, body: { config: { ...site.config, quotes: undefined, eras: null } } })
    assert.equal(res.status, 200, res.text)
  })
})

describe('container log', () => {
  it('prints the start-up warnings, not only the internal log', () => {
    assert.match(serverOutput, /WARNING APP_URL is not set/)

  })
})

describe('rate limits', () => {
  const newDevice = async () => (await api('GET', '/api/party/access')).headers.getSetCookie().find((line) => line.startsWith('party_device=')).split(';')[0]

  it('gives each device a cookie of its own, once', async () => {
    const first = await api('GET', '/api/party/access')
    const line = first.headers.getSetCookie().find((l) => l.startsWith('party_device='))
    assert.match(line, /^party_device=[A-Za-z0-9]{32};.*HttpOnly/i)
    const again = await api('GET', '/api/party/access', { cookie: line.split(';')[0] })
    assert.equal(again.headers.getSetCookie().length, 0)
  })

  it('counts scores and photos per device, so one guest cannot use up the allowance of the others', async () => {
    const [mine, theirs] = [await newDevice(), await newDevice()]
    assert.notEqual(mine, theirs)
    const score = (cookie) => api('POST', '/api/collections/scores/records', { cookie, body: { game: 'bonk', name: 'Lou', score: 3 } })
    const photo = (cookie, token) => {
      const form = new FormData()
      form.append('image', new Blob([png], { type: 'image/png' }), 'p.png')
      form.append('status', token ? 'approved' : 'pending')
      return api('POST', '/api/collections/photos/records', { cookie, token, form })
    }
    for (const send of [score, photo]) {
      const statuses = []
      for (let i = 0; i < 11; i++) statuses.push((await send(mine)).status)
      assert.deepEqual(statuses, [...Array(10).fill(200), 429])
      assert.equal((await send(theirs)).status, 200, 'another device is not held back')
    }
    const sameCollection = await api('POST', '/api/collections/Scores/records', { cookie: mine, body: { game: 'bonk', name: 'Lou', score: 3 } })
    assert.equal(sameCollection.status, 429, 'the collection written another way')
    assert.equal((await photo(mine, adminToken)).status, 200, 'organizers are not limited')
  })

  it('counts every request of a device that sends them all at once', async () => {
    const cookie = await newDevice()
    const statuses = await Promise.all(Array.from({ length: 30 }, () => api('POST', '/api/collections/scores/records', { cookie, body: { game: 'bonk', name: 'Lou', score: 3 } }).then((res) => res.status)))
    assert.equal(statuses.filter((status) => status === 200).length, 10)
    assert.equal(statuses.filter((status) => status === 429).length, 20)
  })

  it('leaves each address a ceiling above what one person needs', async () => {
    const rules = (await api('GET', '/api/settings', { token: adminToken })).json.rateLimits.rules
    const max = (label) => rules.find((rule) => rule.label === label).maxRequests
    assert.deepEqual(['photos:create', 'scores:create', 'POST /api/party/access', '/api/'].map(max), [60, 200, 100, 600])
  })

  it('keeps image files out of the general API quota', async () => {
    const site = await siteRecord()
    const form = new FormData()
    form.append('hero', new Blob([png], { type: 'image/png' }), 'hero.png')
    const hero = (await api('PATCH', `/api/collections/site/records/${site.id}`, { token: adminToken, form })).json.hero
    try {
      const quota = (await api('GET', '/api/settings', { token: adminToken })).json.rateLimits.rules.find((rule) => rule.label === '/api/').maxRequests
      // In waves: opening them all at once overflows the queue of pending connections and resets some.
      const statuses = []
      for (let sent = 0; sent < quota + 10; sent += 50) {
        statuses.push(...(await Promise.all(Array.from({ length: 50 }, () => fetch(`${base}/api/files/site/${site.id}/${hero}`).then((r) => r.status)))))
      }
      assert.deepEqual([...new Set(statuses)], [200])
    } finally {
      assert.equal((await api('PATCH', `/api/collections/site/records/${site.id}`, { token: adminToken, body: { hero: null } })).status, 200)
    }
  })
})

describe('cross-origin requests', () => {
  it('allows only the site\'s own origin once its address is known', async () => {
    await setAppUrlSetting('https://party.example/some/path')
    try {
      const res = await api('GET', '/api/health', { headers: { Origin: 'https://elsewhere.example' } })
      assert.equal(res.headers.get('access-control-allow-origin'), 'https://party.example')
      assert.equal((res.headers.get('vary') ?? '').split(',').filter((v) => v.trim() === 'Origin').length, 1)
    } finally {
      await setAppUrlSetting('http://localhost:8090')
    }
  })
})

describe('static files', () => {
  it('answers 404 for a missing build file instead of the page', async () => {
    const missing = await fetch(base + '/assets/index-gone.js')
    assert.equal(missing.status, 404)
    assert.doesNotMatch(missing.headers.get('content-type') ?? '', /text\/html/)
  })

  it('sends a page typed without its hash to that route', async () => {
    for (const [typed, route] of [['/backstage', '/#/backstage'], ['/reply/abc/', '/#/reply/abc']]) {
      const res = await fetch(base + typed, { redirect: 'manual' })
      assert.equal(res.status, 302, typed)
      assert.equal(res.headers.get('location'), route)
    }
    assert.equal((await fetch(base + '/api/nothing-here')).status, 404)
    assert.equal((await fetch(base + '/healthz', { redirect: 'manual' })).status, 200)
  })

  it('still serves the page and the real files', withSite, async () => {
    assert.equal((await fetch(base + '/favicon.svg')).status, 200)
    const page = await fetch(base + '/')
    assert.equal(page.status, 200)
    assert.match(page.headers.get('content-type') ?? '', /text\/html/)
  })

  it('serves the licence notices of the packages bundled in the site', withSite, async () => {
    const res = await fetch(base + '/third-party-licenses.txt')
    assert.equal(res.status, 200)
    assert.match(res.headers.get('content-type') ?? '', /text\/plain/)
    const notices = await res.text()
    for (const name of ['svelte', 'pocketbase', '@fontsource/dm-sans']) {
      assert.match(notices, new RegExp(`^## ${name} - `, 'm'), name)
    }
  })

  it('compresses the site files and lets browsers keep the ones named after their content', withSite, async () => {
    const script = readdirSync(join(root, 'pb', 'pb_public', 'assets')).find((name) => name.endsWith('.js'))
    const seen = async (path) => {
      const res = await fetch(base + path)
      return [res.status, res.headers.get('content-encoding'), res.headers.get('cache-control')]
    }
    assert.deepEqual(await seen(`/assets/${script}`), [200, 'gzip', 'public, max-age=31536000, immutable'])
    assert.deepEqual(await seen('/assets/missing.js'), [404, null, null], 'a missing file must not be remembered')
    assert.deepEqual(await seen('/favicon.svg'), [200, 'gzip', null])
    assert.deepEqual(await seen('/'), [200, 'gzip', 'no-cache'])
  })
})

describe('share page and calendar', () => {
  it('writes the escaped title into the page', withSite, async () => {
    await patchConfig({ lang: 'en', person: { name: '<b>Mia$&</b>', age: 30, birthYear: 1997, pronoun: 'she' } })
    const page = await api('GET', '/')
    assert.match(page.text, /<title>&lt;b&gt;Mia\$&amp;&lt;\/b&gt; is turning 30<\/title>/)
    assert.match(page.text, /<html lang="en">/)
  })

  it('builds the share image on the Application URL of the settings when APP_URL is unset', withSite, async () => {
    await withShareImage('https://party.example.test/', async () => {
      const page = await api('GET', '/')
      assert.match(page.text, /<meta property="og:image" content="https:\/\/party\.example\.test\/api\/files\/[^"]+\?thumb=800x0">/)
    })
  })

  it('adds no share image while only PocketBase\'s localhost default is set', withSite, async () => {
    await withShareImage('http://localhost:8090', async () => {
      const page = await api('GET', '/')
      assert.equal(page.status, 200)
      assert.doesNotMatch(page.text, /og:image/)
    })
  })

  it('serves an escaped calendar file once the date is set', async () => {
    await patchConfig({ eventDate: '', venueName: 'A, B; C' })
    assert.equal((await api('GET', '/api/party/calendar.ics')).status, 404)
    await patchConfig({ eventDate: '2027-04-17T17:00:00.000Z' })
    const ics = await api('GET', '/api/party/calendar.ics')
    assert.equal(ics.status, 200)
    assert.match(ics.headers.get('content-type') ?? '', /text\/calendar/)
    assert.match(ics.text, /DTSTART:20270417T170000Z/)
    assert.ok(ics.text.includes('LOCATION:A\\, B\\; C\r\n'), ics.text)
  })
})

describe('guest languages', () => {
  before(() => patchConfig({ lang: 'fr', langs: ['fr', 'en'], person: { name: 'Mia', age: 31, birthYear: 1996, pronoun: 'she' }, rsvp: { maybe: true, form: null } }))
  after(() => patchConfig({ lang: 'fr', langs: ['fr'], tr: {} }))

  it('stores the language a guest replied in, the default one when it is not offered', async () => {
    const en = await api('POST', '/api/party/rsvp', { body: { firstName: 'Kim', presence: 'yes', lang: 'en' } })
    const de = await api('POST', '/api/party/rsvp', { body: { firstName: 'Uwe', presence: 'yes', lang: 'de' } })
    const list = (await api('GET', '/api/collections/rsvps/records?filter=(firstName="Kim"||firstName="Uwe")&sort=firstName', { token: adminToken })).json.items
    assert.deepEqual(list.map((r) => [r.firstName, r.lang]), [['Kim', 'en'], ['Uwe', 'fr']])
    const switched = await api('PATCH', '/api/party/rsvp/mine', { headers: { 'X-Reply-Token': de.json.token }, body: { lang: 'en' } })
    assert.equal(switched.status, 200, switched.text)
    const uwe = (await api('GET', `/api/collections/rsvps/records?filter=(firstName="Uwe")`, { token: adminToken })).json.items[0]
    assert.equal(uwe.lang, 'en')
    assert.ok(en.json.token)
  })

  it('writes its errors in the guest\'s language', async () => {
    const fr = await api('GET', '/api/party/rsvp/mine', { lang: 'fr-FR,fr;q=0.9' })
    const en = await api('GET', '/api/party/rsvp/mine', { lang: 'en-GB,en;q=0.9' })
    assert.equal(fr.json.message, 'Lien inconnu.')
    assert.equal(en.json.message, 'Unknown link.')
    await patchConfig({ rsvp: { maybe: false } })
    try {
      const maybe = await api('POST', '/api/party/rsvp', { body: { firstName: 'Jo', presence: 'maybe', lang: 'en' } })
      assert.equal(maybe.json.message, '“Maybe” is no longer offered: please choose yes or no.')
    } finally {
      await patchConfig({ rsvp: { maybe: true } })
    }
  })

  it('stores a translated choice as its main option', async () => {
    const form = [{ kind: 'question', id: 'qfood', type: 'choice', label: 'Entrée ?', options: ['Soupe', 'Salade'], comingOnly: false, tr: { en: { options: ['Soup', 'Salad'] } } }]
    await patchConfig({ rsvp: { maybe: true, form } })
    const res = await api('POST', '/api/party/rsvp', { body: { firstName: 'Ana', presence: 'yes', lang: 'en', answers: { qfood: 'Salad' } } })
    const read = await api('GET', '/api/party/rsvp/mine', { headers: { 'X-Reply-Token': res.json.token } })
    assert.deepEqual(read.json.answers, { qfood: 'Salade' })
    await patchConfig({ rsvp: { maybe: true, form: null } })
  })

  it('gives the entry screen in every offered language', async () => {
    await patchConfig({ texts: { en: { 'gate.title': 'Hello {name}' } } })
    try {
      const state = await api('GET', '/api/party/access')
      assert.deepEqual(state.json.langs, ['fr', 'en'])
      assert.equal(state.json.gate.fr.title, 'Une fête se prépare')
      assert.equal(state.json.gate.en.title, 'Hello Mia')
    } finally {
      await patchConfig({ texts: {} })
    }
  })

  it('names the calendar event and its place in the language asked for', async () => {
    await patchConfig({ eventDate: '2027-04-17T17:00:00.000Z', venueName: 'Chez Mia', tr: { en: { venueName: 'Mia’s place' } } })
    const en = await api('GET', '/api/party/calendar.ics?lang=en')
    assert.ok(en.text.includes('SUMMARY:Mia’s 31st birthday\r\n'), en.text)
    assert.ok(en.text.includes('LOCATION:Mia’s place\r\n'), en.text)
    const fr = await api('GET', '/api/party/calendar.ics?lang=de')
    assert.ok(fr.text.includes('SUMMARY:Les 31 ans de Mia\r\n'), fr.text)
  })

  it('agrees the age in the French server texts, whose engine has no Intl', async () => {
    await patchConfig({ eventDate: '2027-04-17T17:00:00.000Z', person: { name: 'Mia', age: 1, birthYear: 2026, pronoun: 'she' } })
    try {
      const fr = await api('GET', '/api/party/calendar.ics?lang=fr')
      assert.ok(fr.text.includes('SUMMARY:Le premier anniversaire de Mia\r\n'), fr.text)
    } finally {
      await patchConfig({ person: { name: 'Mia', age: 31, birthYear: 1996, pronoun: 'she' } })
    }
  })

  it('reads a stored French text with a colon in a pronoun choice as it did before counts existed', async () => {
    await patchConfig({ eventDate: '2027-04-17T17:00:00.000Z', person: { name: 'Mia', age: 1, birthYear: 2026, pronoun: 'he' }, texts: { fr: { 'calendar.summary': '{Reine:|Roi:} {prenom}, {age} {age:an|ans}' } } })
    try {
      const fr = await api('GET', '/api/party/calendar.ics?lang=fr')
      assert.ok(fr.text.includes('SUMMARY:Roi: Mia\\, 1 an\r\n'), fr.text)
    } finally {
      await patchConfig({ texts: {}, person: { name: 'Mia', age: 31, birthYear: 1996, pronoun: 'she' } })
    }
  })

  it('elides "de" in the French server texts before a name starting with a vowel', async () => {
    await patchConfig({ eventDate: '2027-04-17T17:00:00.000Z', person: { name: 'Inès', age: 31, birthYear: 1996, pronoun: 'she' } })
    try {
      const fr = await api('GET', '/api/party/calendar.ics?lang=fr')
      assert.ok(fr.text.includes('SUMMARY:Les 31 ans d’Inès\r\n'), fr.text)
    } finally {
      await patchConfig({ person: { name: 'Mia', age: 31, birthYear: 1996, pronoun: 'she' } })
    }
  })
})
