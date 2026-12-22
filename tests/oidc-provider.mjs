// An OpenID Connect provider run by the tests: discovery, an authorize page that signs in at once whoever `claims`
// names (the test plays the person at the login form), the code swapped with PKCE, and the user info.
import { createHash, randomBytes } from 'node:crypto'
import { createServer } from 'node:http'

export const CLIENT = { id: 'pinata', secret: 'test-secret' }

export function startProvider(port) {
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
