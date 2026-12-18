// The reply's confirmation mail, through a mail server that takes the message and keeps it for the test.
import { after, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:net'
import { cleanUp, freePort, startServer } from './helpers.mjs'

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
      buffer += chunk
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
    const mail = await mailServer(3000)
    after(mail.close)
    const server = await startServer({ env: { APP_URL: 'https://party.example.test', SMTP_HOST: '127.0.0.1', SMTP_PORT: String(mail.port), SMTP_SENDER: 'party@example.test' } })
    const reply = (contact) => fetch(server.base + '/api/party/rsvp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ firstName: 'Lou', presence: 'yes', contact }) }).then((res) => res.json())
    const started = Date.now()
    const tokens = []
    for (let i = 0; i < 4; i++) tokens.push((await reply('lou@example.test')).token)
    await reply('not an address')
    assert.ok(Date.now() - started < 2000, 'the guest waited for the mail server')
    assert.equal(mail.messages.length, 0)

    for (let i = 0; i < 140 && mail.messages.length < 3; i++) await new Promise((r) => setTimeout(r, 500))
    await new Promise((r) => setTimeout(r, 5000))
    assert.equal(mail.messages.length, 3, server.output())
    const sent = mail.messages.join('\n').replace(/=\r?\n/g, '').replace(/=3D/g, '=')
    assert.match(sent, /To: lou@example\.test/)
    for (const token of tokens.slice(0, 3)) assert.ok(sent.includes(`https://party.example.test/#/reply/${token}`), 'the link of each reply')
    assert.ok(!sent.includes(tokens[3]), 'a fourth mail to the same address')
  })
})
