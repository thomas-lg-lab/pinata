/// <reference path="../../pb_data/types.d.ts" />

const { LANGS, siteConfig, langOf, message, text } = require(`${__hooks}/lib/texts.js`)
const { escapeHtml } = require(`${__hooks}/lib/html.js`)

const RSVP_FIELDS = ['firstName', 'lastName', 'contact', 'presence', 'guests', 'guestNames', 'diet', 'lodging', 'carpoolOffer', 'carpoolNeed', 'song', 'artist', 'message']

function applyRsvp(app, record, body) {
  const previous = record.getString('presence')
  if (body.presence === 'maybe' && previous !== 'maybe' && (siteConfig(app).config.rsvp || {}).maybe === false) {
    throw new BadRequestError(message(app, 'maybeClosed'))
  }
  for (const key of RSVP_FIELDS) {
    if (body[key] !== undefined) {
      record.set(key, body[key])
    }
  }
  if (body.answers !== undefined) {
    record.set('answers', cleanAnswers(app, body.answers))
  }
  if (record.getString('presence') === 'no') {
    for (const key of ['guests', 'guestNames', 'diet', 'lodging', 'carpoolOffer', 'carpoolNeed', 'song', 'artist']) {
      record.set(key, key === 'guests' ? 0 : key === 'lodging' || key.indexOf('carpool') === 0 ? false : '')
    }
    const form = (siteConfig(app).config.rsvp || {}).form
    const comingOnly = Array.isArray(form) ? form.filter((i) => i && i.kind === 'question' && i.comingOnly).map((i) => i.id) : []
    if (comingOnly.length) {
      const answers = JSON.parse(record.getString('answers') || '{}') || {}
      for (const id of comingOnly) delete answers[id]
      record.set('answers', answers)
    }
  }
}

const MAILS_PER_ADDRESS = 3
const MAIL_WINDOW_MS = 24 * 3600 * 1000

// The reply form is open to anyone with the code, so without this cap it could be used to send
// mail from the party's address to any inbox.
function mailAllowed(app, address) {
  const key = 'rsvpMail:' + address.toLowerCase()
  const now = Date.now()
  const sent = (app.store().get(key) || []).filter((t) => now - t < MAIL_WINDOW_MS)
  if (sent.length >= MAILS_PER_ADDRESS) {
    return false
  }
  sent.push(now)
  app.store().set(key, sent)
  return true
}

function cleanAnswers(app, answers) {
  const form = (siteConfig(app).config.rsvp || {}).form
  const questions = Array.isArray(form) ? form.filter((i) => i && i.kind === 'question' && i.id) : []
  const source = answers && typeof answers === 'object' ? answers : {}
  const out = {}
  for (const q of questions) {
    const value = source[q.id]
    if (q.type === 'yesno') {
      if (value === true || value === false) out[q.id] = value
    } else if (q.type === 'choice') {
      if (typeof value === 'string' && (q.options || []).indexOf(value) !== -1) out[q.id] = value
    } else if (typeof value === 'string' && value.trim()) {
      out[q.id] = value.slice(0, 500)
    }
  }
  return out
}

function publicRsvp(record) {
  const out = {}
  for (const key of RSVP_FIELDS) {
    out[key] = record.get(key)
  }
  out.answers = JSON.parse(record.getString('answers') || '{}') || {}
  return out
}

function findByToken(app, token) {
  if (!token || token.length !== 32) {
    return null
  }
  try {
    return app.findFirstRecordByData('rsvps', 'token', token)
  } catch (_) {
    return null
  }
}

function sendEditLink(app, record) {
  const contact = record.getString('contact')
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact)) {
    return
  }
  const settings = app.settings()
  if (!settings.smtp.enabled || !settings.meta.appURL || !mailAllowed(app, contact)) {
    return
  }
  const link = settings.meta.appURL.replace(/\/$/, '') + '/#/reply/' + record.getString('token')
  const name = record.getString('firstName')
  const config = siteConfig(app).config
  const mail = new MailerMessage({
    from: { address: settings.meta.senderAddress, name: text(config, 'mail.sender') },
    to: [{ address: contact }],
    subject: text(config, 'mail.subject'),
    html: LANGS[langOf(config)].messages.mail(escapeHtml(name), link),
  })
  try {
    app.newMailClient().send(mail)
  } catch (err) {
    app.logger().error('rsvp mail failed', 'error', String(err))
  }
}

module.exports = { applyRsvp, publicRsvp, findByToken, sendEditLink }
