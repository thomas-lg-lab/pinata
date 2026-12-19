// Organizer login through OIDC, played end to end against an identity provider run by the test: discovery, the
// browser's trip to the authorize page, the code swapped with PKCE, and the user info PocketBase reads.
import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { cleanUp, freePort, startServer, tempDir } from './helpers.mjs'

const CLIENT = { id: 'pinata', secret: 'test-secret' }
const REDIRECT = 'http://127.0.0.1/redirect'
const listed = 'orga@example.test'

/** The provider signs in whoever `claims` names: the test plays the person at the login form. */
function startProvider(port) {
  const issuer = `http://127.0.0.1:${port}`
  const codes = new Map()
  const tokens = new Map()
  const provider = { issuer, claims: {}, close: async () => {} }
  const handle = async (req, res) => {
    const url = new URL(req.url, issuer)
    let body = ''
    for await (const chunk of req) body += chunk
    const json = (status, data) => res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(data))
    if (url.pathname === '/.well-known/openid-configuration') {
      return json(200, { issuer, authorization_endpoint: `${issuer}/authorize`, token_endpoint: `${issuer}/token`, userinfo_endpoint: `${issuer}/userinfo` })
    }
    if (url.pathname === '/authorize') {
      const q = url.searchParams
      if (q.get('client_id') !== CLIENT.id || q.get('response_type') !== 'code' || q.get('code_challenge_method') !== 'S256' || !q.get('code_challenge')) return json(400, { error: 'invalid_request' })
      const code = randomBytes(12).toString('hex')
      codes.set(code, { challenge: q.get('code_challenge'), redirect: q.get('redirect_uri'), claims: provider.claims })
      return res.writeHead(302, { Location: `${q.get('redirect_uri')}?code=${code}&state=${q.get('state')}` }).end()
    }
    if (url.pathname === '/token') {
      const form = new URLSearchParams(body)
      const basic = Buffer.from((req.headers.authorization ?? '').replace(/^Basic /, ''), 'base64').toString().split(':').map(decodeURIComponent)
      const [id, secret] = basic.length === 2 ? basic : [form.get('client_id'), form.get('client_secret')]
      const grant = codes.get(form.get('code'))
      codes.delete(form.get('code'))
      const verifier = createHash('sha256').update(form.get('code_verifier') ?? '').digest('base64url')
      if (id !== CLIENT.id || secret !== CLIENT.secret || !grant || grant.challenge !== verifier || grant.redirect !== form.get('redirect_uri')) {
        return json(400, { error: 'invalid_grant' })
      }
      const token = randomBytes(12).toString('hex')
      tokens.set(token, grant.claims)
      return json(200, { access_token: token, token_type: 'Bearer', expires_in: 3600 })
    }
    if (url.pathname === '/userinfo') {
      const claims = tokens.get((req.headers.authorization ?? '').replace(/^Bearer /, ''))
      return claims ? json(200, claims) : json(401, { error: 'invalid_token' })
    }
    res.writeHead(404).end()
  }
  const server = createServer((req, res) => void handle(req, res)).listen(port, '127.0.0.1')
  provider.close = () => new Promise((done) => server.close(done))
  return provider
}

let provider
let server
let emailsFile

before(async () => {
  provider = startProvider(await freePort())
  emailsFile = join(tempDir(), 'organizer-emails')
  writeFileSync(emailsFile, `${listed}\n`)
  server = await startServer({
    env: { OIDC_ISSUER: provider.issuer, OIDC_CLIENT_ID: CLIENT.id, OIDC_CLIENT_SECRET: CLIENT.secret, ORGANIZER_EMAILS: '', ORGANIZER_EMAILS_FILE: emailsFile },
  })
  // The party's limit of 10 logins a minute would turn this file's logins into 429s, which say nothing about the list.
  const settings = await (await fetch(`${server.base}/api/settings`, { headers: { Authorization: server.token } })).json()
  const rules = settings.rateLimits.rules.map((rule) => (rule.label === '*:auth' ? { ...rule, maxRequests: 1000 } : rule))
  const saved = await fetch(`${server.base}/api/settings`, {
    method: 'PATCH',
    headers: { Authorization: server.token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ rateLimits: { ...settings.rateLimits, rules } }),
  })
  assert.equal(saved.status, 200, await saved.text())
})
after(async () => {
  await cleanUp()
  await provider?.close()
})

/** What the login popup does: open the provider's page, come back with a code, and hand it to PocketBase. */
async function login(claims) {
  provider.claims = claims
  const methods = await (await fetch(`${server.base}/api/collections/organizers/auth-methods`)).json()
  const oidc = methods.oauth2.providers.find((p) => p.name === 'oidc')
  const back = await fetch(oidc.authURL + encodeURIComponent(REDIRECT), { redirect: 'manual' })
  assert.equal(back.status, 302, await back.text())
  const returned = new URL(back.headers.get('location'))
  assert.equal(returned.searchParams.get('state'), oidc.state)
  const res = await fetch(`${server.base}/api/collections/organizers/auth-with-oauth2`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider: 'oidc', code: returned.searchParams.get('code'), codeVerifier: oidc.codeVerifier, redirectURL: REDIRECT }),
  })
  return { status: res.status, json: await res.json() }
}

const organizers = async () => (await (await fetch(`${server.base}/api/collections/organizers/records?perPage=500`, { headers: { Authorization: server.token } })).json()).totalItems

const person = (email, extra = {}) => ({ sub: `sub-${email}`, email, email_verified: true, name: 'Orga', ...extra })

describe('organizer login through OIDC', () => {
  it('lets an organizer on the list in, and creates their account with the name the provider gives', async () => {
    const res = await login(person(listed))
    assert.equal(res.status, 200, JSON.stringify(res.json))
    assert.deepEqual([res.json.record.email, res.json.record.name], [listed, 'Orga'])
    const replies = await fetch(`${server.base}/api/collections/rsvps/records`, { headers: { Authorization: res.json.token } })
    assert.equal(replies.status, 200)
  })

  it('turns away an address off the list, and creates no account for it', async () => {
    const before = await organizers()
    const res = await login(person('stranger@example.test'))
    assert.equal(res.status, 403, JSON.stringify(res.json))
    assert.equal(await organizers(), before)
  })

  // PocketBase drops the email of a user whose provider does not say it is verified (tools/auth/oidc.go, read with
  // cast.ToBool, so the text "true" vouches too): an address on the list proves nothing until the provider vouches for it.
  const claims = [['false', false, 403], ['the text "false"', 'false', 403], ['missing', undefined, 403], ['the text "true"', 'true', 200], ['true', true, 200]]
  for (const [i, [what, verified, status]] of claims.entries()) {
    it(`${status === 200 ? 'lets in' : 'turns away'} an address on the list whose email_verified is ${what}`, async () => {
      const email = `verified-${i}@example.test`
      writeFileSync(emailsFile, `${listed},${email}\n`)
      try {
        const before = await organizers()
        const res = await login(person(email, { email_verified: verified }))
        assert.equal(res.status, status, JSON.stringify(res.json))
        assert.equal(await organizers(), before + (status === 200 ? 1 : 0))
      } finally {
        writeFileSync(emailsFile, `${listed}\n`)
      }
    })
  }

  it('turns away an organizer already signed up once the provider stops vouching for their email', async () => {
    assert.equal((await login(person(listed))).status, 200)
    const res = await login(person(listed, { email_verified: false }))
    assert.equal(res.status, 403, JSON.stringify(res.json))
  })

  it('turns away an organizer whose provider now gives them an address off the list, though their account is linked', async () => {
    assert.equal((await login(person(listed))).status, 200)
    const res = await login({ ...person(listed), email: 'moved@example.test' })
    assert.equal(res.status, 403, JSON.stringify(res.json))
  })

  it('locks out an organizer taken off the list: no new login, no refreshed session', async () => {
    const { token } = (await login(person(listed))).json
    writeFileSync(emailsFile, 'someone-else@example.test\n')
    try {
      assert.equal((await login(person(listed))).status, 403)
      const refreshed = await fetch(`${server.base}/api/collections/organizers/auth-refresh`, { method: 'POST', headers: { Authorization: token } })
      assert.equal(refreshed.status, 401)
    } finally {
      writeFileSync(emailsFile, `${listed}\n`)
    }
    assert.equal((await login(person(listed))).status, 200, 'back on the list')
  })
})
