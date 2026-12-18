/// <reference path="../../pb_data/types.d.ts" />

const { LANGS, siteConfig, pickLang, text } = require(`${__hooks}/lib/texts.js`)
const { escapeHtml } = require(`${__hooks}/lib/html.js`)
const { appUrl } = require(`${__hooks}/lib/env.js`)
const log = require(`${__hooks}/lib/log.js`)

const RSVP_FIELDS = ['firstName', 'lastName', 'contact', 'presence', 'guests', 'guestNames', 'diet', 'lodging', 'carpoolOffer', 'carpoolNeed', 'song', 'artist', 'message']

function applyRsvp(app, record, body) {
  const config = siteConfig(app).config
  const lang = pickLang(config, body.lang || record.getString('lang'))
  const previous = record.getString('presence')
  if (body.presence === 'maybe' && previous !== 'maybe' && (config.rsvp || {}).maybe === false) {
    const text = LANGS[lang].messages.maybeClosed
    throw new BadRequestError(text, { presence: new ValidationError('maybe_closed', text) })
  }
  record.set('lang', lang)
  for (const key of RSVP_FIELDS) {
    if (body[key] !== undefined) {
      record.set(key, body[key])
    }
  }
  if (body.answers !== undefined) {
    record.set('answers', cleanAnswers(app, body.answers))
  }
  if (record.getInt('guests') <= 0) {
    record.set('guestNames', '')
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

// A choice answer is stored as its option's id (`optionIds` lines up with `options`), so renaming an option keeps the
// answers given. A question saved before options had ids uses their texts; an answer sent as a text, in the main
// language or a translation, is mapped to the option at the same index.
function optionId(q, value) {
  const options = q.options || []
  const ids = Array.isArray(q.optionIds) && q.optionIds.length === options.length ? q.optionIds : options
  if (typeof value !== 'string') {
    return null
  }
  if (ids.indexOf(value) !== -1) {
    return value
  }
  const tr = q.tr || {}
  for (const texts of [options].concat(Object.keys(tr).map((lang) => (tr[lang] || {}).options || []))) {
    const i = texts.indexOf(value)
    if (i !== -1 && i < ids.length) {
      return ids[i]
    }
  }
  return null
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
      const option = optionId(q, value)
      if (option !== null) out[q.id] = option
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

const MAIL_QUEUE = 'pinata.replyMails'

function wantsMail(app, record) {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(record.getString('contact')) && app.settings().smtp.enabled && !!appUrl()
}

/**
 * The mail leaves a little later, from a scheduled job (rsvp.pb.js): sent inside the request, a slow or unreachable
 * mail server kept the guest on "Sending…" until they retried and replied twice. The queue is in memory: a restart in
 * that minute loses the mail, and the guest still has the link shown on the thanks page.
 */
function queueEditLink(app, record) {
  if (!wantsMail(app, record)) {
    return
  }
  const id = record.id
  app.store().setFunc(MAIL_QUEUE, (waiting) => (waiting || []).concat(id))
}

function takeQueuedLinks(app) {
  let ids = []
  app.store().setFunc(MAIL_QUEUE, (waiting) => {
    ids = waiting || []
    return []
  })
  return ids
}

function sendQueuedLinks(app) {
  for (const id of takeQueuedLinks(app)) {
    try {
      // Not findRecordById: it throws for a reply deleted since, which is not a failure.
      const found = app.findRecordsByIds('rsvps', [id])
      if (found.length) {
        sendEditLink(app, found[0])
      }
    } catch (err) {
      log.error(app, 'A reply link email could not be prepared (details in the PocketBase logs)', { error: err }, { privateDetails: true })
    }
  }
}

function warnOfLostLinks(app) {
  const lost = takeQueuedLinks(app).length
  if (lost) {
    log.warn(app, `The server stopped before sending ${lost} reply link email(s): these guests only have the link shown after their reply.`)
  }
}

function sendEditLink(app, record) {
  const contact = record.getString('contact')
  if (!wantsMail(app, record) || !mailAllowed(app, contact)) {
    return
  }
  const settings = app.settings()
  const appURL = appUrl()
  const link = appURL + '/#/reply/' + record.getString('token')
  const name = record.getString('firstName')
  const config = siteConfig(app).config
  const lang = pickLang(config, record.getString('lang'))
  const mail = new MailerMessage({
    from: { address: settings.meta.senderAddress, name: text(config, 'mail.sender', lang) },
    to: [{ address: contact }],
    subject: text(config, 'mail.subject', lang),
    html: LANGS[lang].messages.mail(escapeHtml(name), link),
  })
  try {
    app.newMailClient().send(mail)
  } catch (err) {
    // SMTP errors usually quote the recipient: the guest's address stays out of the container log.
    log.error(app, 'Reply link email failed (details in the PocketBase logs)', { error: err }, { privateDetails: true })
  }
}

module.exports = { applyRsvp, publicRsvp, findByToken, queueEditLink, sendQueuedLinks, warnOfLostLinks }
