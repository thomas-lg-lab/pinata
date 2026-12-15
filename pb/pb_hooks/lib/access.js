/// <reference path="../../pb_data/types.d.ts" />

const { appUrl } = require(`${__hooks}/lib/env.js`)

const ACCESS_COOKIE = 'party_access'

function normalizeCode(code) {
  return String(code || '').toLowerCase().replace(/\s+/g, '')
}

/** Throws on anything but a missing record, so a failed read never opens the gate. */
function accessRecord(app) {
  try {
    return app.findFirstRecordByFilter('access', '')
  } catch (err) {
    if (String(err).indexOf('no rows in result set') !== -1) {
      return null
    }
    throw err
  }
}

/** A missing record counts as a code: it only happens when someone deleted it, until the next start recreates it. */
function codeRequired(record) {
  return !record || normalizeCode(record.getString('code')) !== ''
}

function accessToken(record) {
  return $security.hs256(normalizeCode(record.getString('code')), record.getString('salt'))
}

function isTrusted(e) {
  return !!e.auth && (e.hasSuperuserAuth() || e.auth.collection().name === 'organizers')
}

function hasAccess(e) {
  if (isTrusted(e)) {
    return true
  }
  const record = accessRecord(e.app)
  if (!codeRequired(record)) {
    return true
  }
  if (!record) {
    return false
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

module.exports = { normalizeCode, accessRecord, codeRequired, isTrusted, hasAccess, grantAccess }
