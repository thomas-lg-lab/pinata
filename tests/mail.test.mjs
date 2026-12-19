// The reply's confirmation mail, through a mail server that takes the message and keeps it for the test.
import { after, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:net'
import { cleanUp, freePort, openSite, startServer } from './helpers.mjs'

after(cleanUp)

/** A mail server that accepts everything, after `delay` ms of silence for each connection. */
async function mailServer(delay) {
  const port = await freePort()
  const messages = []
  const server = createServer((socket) => {
    let inData = false
    let message = ''
    let buffer = ''
    setTimeout(() => socket.write('220 test\r\n'), delay)
    socket.on('error', () => {})
    socket.on('data', (chunk) => {
      buffer += String(chunk)
      let end
      while ((end = buffer.indexOf('\r\n')) !== -1) {
        const line = buffer.slice(0, end)
        buffer = buffer.slice(end + 2)
        if (inData) {
          if (line === '.') {
            inData = false
            messages.push(message)
            message = ''
            socket.write('250 kept\r\n')
          } else {
            message += line + '\n'
          }
        } else if (/^DATA/i.test(line)) {
          inData = true
          socket.write('354 go on\r\n')
        } else if (/^QUIT/i.test(line)) {
          socket.end('221 bye\r\n')
        } else {
          socket.write('250 ok\r\n')
        }
      }
    })
  })
  await new Promise((done) => server.listen(port, '127.0.0.1', done))
  return { port, messages, close: () => server.close() }
}

describe('the mail with the reply link', () => {
  it('leaves after the answer to the guest, with their link, three times a day per address at most', { timeout: 150000 }, async () => {
    const silence = 3000
    const mail = await mailServer(silence)
    after(mail.close)
    const server = await startServer({ env: { APP_URL: 'https://party.example.test', SMTP_HOST: '127.0.0.1', SMTP_PORT: String(mail.port), SMTP_SENDER: 'party@example.test' } })
    await openSite(server)
    const reply = (contact) => fetch(server.base + '/api/party/rsvp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ firstName: 'Lou', presence: 'yes', contact }) }).then((res) => res.json())
    const started = Date.now()
    const tokens = []
    for (let i = 0; i < 4; i++) tokens.push((await reply('lou@example.test')).token)
    await reply('not an address')
    assert.ok(Date.now() - started < silence, 'the guest waited for the mail server')
    assert.equal(mail.messages.length, 0)
    await reply('gone@example.test')
    const auth = { Authorization: server.token }
    const gone = (await (await fetch(server.base + '/api/collections/rsvps/records?filter=' + encodeURIComponent('contact="gone@example.test"'), { headers: auth })).json()).items[0]
    assert.equal((await fetch(`${server.base}/api/collections/rsvps/records/${gone.id}`, { method: 'DELETE', headers: auth })).status, 204)

    for (let i = 0; i < 140 && mail.messages.length < 3; i++) await new Promise((r) => setTimeout(r, 500))
    await new Promise((r) => setTimeout(r, 5000))
    assert.equal(mail.messages.length, 3, server.output())
    const sent = mail.messages.join('\n').replace(/=\r?\n/g, '').replace(/=3D/g, '=')
    assert.match(sent, /To: lou@example\.test/)
    for (const token of tokens.slice(0, 3)) assert.ok(sent.includes(`https://party.example.test/#/reply/${token}`), 'the link of each reply')
    assert.ok(!sent.includes(tokens[3]), 'a fourth mail to the same address')
    assert.ok(!server.output().includes('could not be prepared'), 'a reply deleted before its mail left was reported as a failure')
  })

  it('says how many mails a stop left unsent', async () => {
    const mail = await mailServer(0)
    after(mail.close)
    const server = await startServer({ env: { APP_URL: 'https://party.example.test', SMTP_HOST: '127.0.0.1', SMTP_PORT: String(mail.port), SMTP_SENDER: 'party@example.test' } })
    await openSite(server)
    const reply = (contact) => fetch(server.base + '/api/party/rsvp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ firstName: 'Lou', presence: 'yes', contact }) })
    assert.equal((await reply('lou@example.test')).status, 200)
    assert.equal((await reply('not an address')).status, 200)
    await server.stop()
    for (let i = 0; i < 50 && !server.output().includes('stopped before sending'); i++) await new Promise((r) => setTimeout(r, 100))
    assert.match(server.output(), /stopped before sending 1 reply link email/)
  })
})
