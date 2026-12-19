/// <reference path="../pb_data/types.d.ts" />

routerAdd('GET', '/api/party/access', (e) => {
  const { accessRecord, codeRequired, isPublished, isTrusted, hasAccess, grantAccess } = require(`${__hooks}/lib/access.js`)
  const { LANGS, siteConfig, langOf, offeredLangs, text } = require(`${__hooks}/lib/texts.js`)
  const record = accessRecord(e.app)
  const required = codeRequired(record)
  const closed = !isPublished(record)
  const granted = hasAccess(e)
  if (record && required && !closed && isTrusted(e)) {
    grantAccess(e, record)
  }
  const config = siteConfig(e.app).config
  const gate = {}
  for (const lang of offeredLangs(config)) {
    gate[lang] = closed
      ? { title: LANGS[lang].messages.siteClosedTitle, text: LANGS[lang].messages.siteClosed }
      : { title: text(config, 'gate.title', lang), text: text(config, 'gate.text', lang) }
  }
  // This answer is public before the code: only the colours the code screen paints with leave the config.
  const theme = {}
  for (const key of ['ground', 'ink', 'pink', 'sun', 'plum', 'lilac']) {
    if (config.theme && typeof config.theme[key] === 'string') {
      theme[key] = config.theme[key]
    }
  }
  return e.json(200, {
    required: required,
    closed: closed,
    granted: granted,
    theme: theme,
    gate: gate,
    lang: langOf(config),
    langs: offeredLangs(config),
  })
})

routerAdd('POST', '/api/party/access', (e) => {
  const { normalizeCode, accessRecord, codeRequired, isPublished, grantAccess } = require(`${__hooks}/lib/access.js`)
  const { message } = require(`${__hooks}/lib/texts.js`)
  const record = accessRecord(e.app)
  if (!record) {
    const text = message(e.app, 'accessRequired', e)
    throw new ForbiddenError(text, { code: new ValidationError('access_unavailable', text) })
  }
  if (!isPublished(record)) {
    const text = message(e.app, 'siteClosed', e)
    throw new ForbiddenError(text, { code: new ValidationError('site_closed', text) })
  }
  if (!codeRequired(record)) {
    return e.json(200, { granted: true })
  }
  // The per-IP limit cannot stop guesses sent from many addresses, or through a spoofed TRUSTED_IP_HEADER when the
  // port is reachable without the proxy. Past this many wrong codes in 10 minutes, every attempt waits: guests who
  // already entered the code and organizers are not affected.
  const window = 10 * 60 * 1000
  const max = parseInt($os.getenv('PARTY_GATE_MAX_FAILURES'), 10) || 300
  const store = e.app.store()
  if (Date.now() - (store.get('pinata.gateFailuresSince') || 0) > window) {
    store.set('pinata.gateFailuresSince', Date.now())
    store.set('pinata.gateFailures', 0)
  }
  if ((store.get('pinata.gateFailures') || 0) >= max) {
    throw new TooManyRequestsError(message(e.app, 'tooManyAttempts', e))
  }
  const { WRONG_CODE_RULE, refund, spend } = require(`${__hooks}/lib/limits.js`)
  const address = e.realIP()
  // Counted before the comparison and given back by a right code: counting only after a miss let guesses sent all at
  // once be compared before the first of them was counted.
  if (!spend(e, address, WRONG_CODE_RULE)) {
    throw new TooManyRequestsError(message(e.app, 'tooManyAttempts', e))
  }
  const expected = normalizeCode(record.getString('code'))
  const given = normalizeCode(e.requestInfo().body.code)
  if (given === '' || !$security.equal(given, expected)) {
    const failures = (store.get('pinata.gateFailures') || 0) + 1
    store.set('pinata.gateFailures', failures)
    if (failures === max) {
      const log = require(`${__hooks}/lib/log.js`)
      log.warn(e.app, 'Too many wrong access codes: new attempts wait until the 10-minute window ends. Guests who already entered the code are not affected.', { failures: failures, limit: max })
    }
    throw new BadRequestError(message(e.app, 'wrongCode', e), { code: new ValidationError('invalid', message(e.app, 'wrongCode', e)) })
  }
  refund(e, address, WRONG_CODE_RULE)
  grantAccess(e, record)
  return e.json(200, { granted: true })
})

// Shorter codes fall to guessing even under the rate limits. A code already saved keeps working; the check only runs
// for organizers here, so a guest's attempt is still refused by the collection rule rather than told the length.
function refuseShortCode(e) {
  const { normalizeCode, isTrusted } = require(`${__hooks}/lib/access.js`)
  const code = normalizeCode(e.record.getString('code'))
  const before = e.record.isNew() ? '' : normalizeCode(e.record.original().getString('code'))
  if (isTrusted(e) && code !== '' && code !== before && code.length < 6) {
    const { message } = require(`${__hooks}/lib/texts.js`)
    const text = message(e.app, 'codeTooShort', e)
    throw new BadRequestError(text, { code: new ValidationError('code_too_short', text) })
  }
  e.next()
}
onRecordCreateRequest(refuseShortCode, 'access')
onRecordUpdateRequest(refuseShortCode, 'access')

// The access cookie is signed from the code and the salt: a new salt with every new code means that putting an old
// code back does not revive the cookies given out for it.
onRecordUpdate((e) => {
  const { normalizeCode } = require(`${__hooks}/lib/access.js`)
  if (normalizeCode(e.record.getString('code')) !== normalizeCode(e.record.original().getString('code'))) {
    e.record.set('salt', $security.randomString(40))
  }
  e.next()
}, 'access')
