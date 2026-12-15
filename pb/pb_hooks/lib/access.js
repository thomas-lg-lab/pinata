/// <reference path="../../pb_data/types.d.ts" />

const { appUrl } = require(`${__hooks}/lib/env.js`)

const ACCESS_COOKIE = 'party_access'

function normalizeCode(code) {
  return String(code || '').toLowerCase().replace(/\s+/g, '')
}

function accessRecord(app) {
  try {
    return app.findFirstRecordByFilter('access', '')
  } catch (_) {
    return null
  }
}

function accessToken(record) {
  return $security.hs256(normalizeCode(record.getString('code')), record.getString('salt'))
}

function isTrusted(e) {
  return !!e.auth && (e.hasSuperuserAuth() || e.auth.collection().name === 'organizers')
}

function hasAccess(e) {
  const record = accessRecord(e.app)
  if (!record || normalizeCode(record.getString('code')) === '') {
    return true
  }
  if (isTrusted(e)) {
    return true
  }
  let value = ''
  try {
    value = e.request.cookie(ACCESS_COOKIE).value
  } catch (_) {
    return false
  }
  return value !== '' && $security.equal(value, accessToken(record))
}

function grantAccess(e, record) {
  e.setCookie(new Cookie({
    name: ACCESS_COOKIE,
    value: accessToken(record),
    path: '/',
    maxAge: 60 * 60 * 24 * 180,
    httpOnly: true,
    secure: appUrl().indexOf('https://') === 0,
    sameSite: 2,
  }))
}

module.exports = { normalizeCode, accessRecord, isTrusted, hasAccess, grantAccess }
