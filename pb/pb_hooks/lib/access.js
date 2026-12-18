/// <reference path="../../pb_data/types.d.ts" />

const { appUrl, isAllowedOrganizer } = require(`${__hooks}/lib/env.js`)

const ACCESS_COOKIE = 'party_access'

function normalizeCode(code) {
  return String(code || '').toLowerCase().replace(/\s+/g, '')
}

/** Null when the record is missing; a failed read throws, so it never opens the gate. */
function accessRecord(app) {
  const found = app.findRecordsByFilter('access', '', '', 1, 0)
  return found.length ? found[0] : null
}

/** A missing record counts as a code: it only happens when someone deleted it, until the next start recreates it. */
function codeRequired(record) {
  return !record || normalizeCode(record.getString('code')) !== ''
}

function accessToken(record) {
  return $security.hs256(normalizeCode(record.getString('code')), record.getString('salt'))
}

/**
 * An organizer taken off the list keeps a valid token until it expires, and the collection rules only ask whether the
 * token is an organizer's. Dropping it here, before any rule runs, leaves them the rights of a guest.
 */
function dropRemovedOrganizer(e) {
  if (e.auth && e.auth.collection().name === 'organizers' && !isAllowedOrganizer(e.auth.email())) {
    e.auth = null
  }
}

function isTrusted(e) {
  return !!e.auth && (e.hasSuperuserAuth() || (e.auth.collection().name === 'organizers' && isAllowedOrganizer(e.auth.email())))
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
    // A realtime subscription's event carries its request one level down: read from e.request alone, a guest's
    // cookie was never seen there and every guest subscription was refused.
    value = (e.request || e.requestEvent.request).cookie(ACCESS_COOKIE).value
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

module.exports = { normalizeCode, accessRecord, codeRequired, dropRemovedOrganizer, isTrusted, hasAccess, grantAccess }
