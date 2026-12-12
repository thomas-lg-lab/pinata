/// <reference path="../pb_data/types.d.ts" />

routerAdd('GET', '/api/party/access', (e) => {
  const { normalizeCode, accessRecord, isTrusted, hasAccess, grantAccess } = require(`${__hooks}/lib/access.js`)
  const { siteConfig, langOf, message, text } = require(`${__hooks}/lib/texts.js`)
  const record = accessRecord(e.app)
  const required = !!record && normalizeCode(record.getString('code')) !== ''
  const granted = hasAccess(e)
  if (required && isTrusted(e)) {
    grantAccess(e, record)
  }
  const config = siteConfig(e.app).config
  return e.json(200, {
    required: required,
    granted: granted,
    theme: config.theme || {},
    title: text(config, 'gate.title'),
    text: text(config, 'gate.text'),
    lang: langOf(config),
  })
})

routerAdd('POST', '/api/party/access', (e) => {
  const { normalizeCode, accessRecord, isTrusted, hasAccess, grantAccess } = require(`${__hooks}/lib/access.js`)
  const { siteConfig, langOf, message, text } = require(`${__hooks}/lib/texts.js`)
  const record = accessRecord(e.app)
  const expected = record ? normalizeCode(record.getString('code')) : ''
  if (expected === '') {
    return e.json(200, { granted: true })
  }
  const given = normalizeCode(e.requestInfo().body.code)
  if (given === '' || !$security.equal(given, expected)) {
    throw new BadRequestError(message(e.app, 'wrongCode'), { code: new ValidationError('invalid', message(e.app, 'wrongCode')) })
  }
  grantAccess(e, record)
  return e.json(200, { granted: true })
})
