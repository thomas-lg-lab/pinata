// Settings read at start (PARTY_DISABLE_ADMIN_UI, PARTY_GATE_MAX_FAILURES): each check runs a server of its own,
// apart from api.test.mjs whose server keeps the defaults.
import { after, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { admin, cleanUp, openSite, startServer } from './helpers.mjs'

after(cleanUp)

const post = (base, path, body, token) =>
  fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: token } : {}) }, body: JSON.stringify(body) })

describe('gate settings', () => {
  it('closes the superuser API along with the admin pages when PARTY_DISABLE_ADMIN_UI=1', async () => {
    const { base, token } = await startServer({ env: { PARTY_DISABLE_ADMIN_UI: '1' } })
    assert.equal(token, null)
    assert.equal((await fetch(base + '/_/')).status, 404)
    assert.equal((await post(base, '/api/collections/_superusers/auth-with-password', { identity: admin.email, password: admin.password })).status, 404)
    assert.equal((await fetch(base + '/api/health')).status, 200)
  })

  it('makes every attempt wait once too many wrong codes were sent, the right one included', async () => {
    const { base, token, output } = await startServer({ env: { PARTY_GATE_MAX_FAILURES: '3' } })
    await openSite({ base, token })
    const access = (await (await fetch(base + '/api/collections/access/records', { headers: { Authorization: token } })).json()).items[0]
    const set = await fetch(`${base}/api/collections/access/records/${access.id}`, { method: 'PATCH', headers: { Authorization: token, 'Content-Type': 'application/json' }, body: JSON.stringify({ code: 'Confetti 42' }) })
    assert.equal(set.status, 200)
    for (let i = 0; i < 3; i++) assert.equal((await post(base, '/api/party/access', { code: 'wrong guess' })).status, 400)
    const blocked = await post(base, '/api/party/access', { code: 'Confetti 42' })
    assert.equal(blocked.status, 429)
    assert.match((await blocked.json()).message, /Trop d’essais/)
    assert.equal(output().match(/Too many wrong access codes/g)?.length, 1, 'the container log says it once')
  })
})
