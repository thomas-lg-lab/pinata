/// <reference path="../pb_data/types.d.ts" />

routerAdd('GET', '/api/party/access', (e) => {
  const { normalizeCode, accessRecord, isTrusted, hasAccess, grantAccess } = require(`${__hooks}/lib/access.js`)
  const { siteConfig, langOf, offeredLangs, message, text } = require(`${__hooks}/lib/texts.js`)
  const record = accessRecord(e.app)
  const required = !!record && normalizeCode(record.getString('code')) !== ''
  const granted = hasAccess(e)
  if (required && isTrusted(e)) {
    grantAccess(e, record)
  }
  const config = siteConfig(e.app).config
  const gate = {}
  for (const lang of offeredLangs(config)) {
    gate[lang] = { title: text(config, 'gate.title', lang), text: text(config, 'gate.text', lang) }
  }
  return e.json(200, {
    required: required,
    granted: granted,
    theme: config.theme || {},
    gate: gate,
    lang: langOf(config),
    langs: offeredLangs(config),
  })
})

routerAdd('POST', '/api/party/access', (e) => {
  const { normalizeCode, accessRecord, isTrusted, hasAccess, grantAccess } = require(`${__hooks}/lib/access.js`)
  const { siteConfig, langOf, offeredLangs, message, text } = require(`${__hooks}/lib/texts.js`)
  const record = accessRecord(e.app)
  const expected = record ? normalizeCode(record.getString('code')) : ''
  if (expected === '') {
    return e.json(200, { granted: true })
  }
  const given = normalizeCode(e.requestInfo().body.code)
  if (given === '' || !$security.equal(given, expected)) {
    throw new BadRequestError(message(e.app, 'wrongCode', e), { code: new ValidationError('invalid', message(e.app, 'wrongCode', e)) })
  }
  grantAccess(e, record)
  return e.json(200, { granted: true })
})
