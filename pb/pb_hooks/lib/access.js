/// <reference path="../../pb_data/types.d.ts" />

const { appUrl, isAllowedOrganizer } = require(`${__hooks}/lib/env.js`)

const ACCESS_COOKIE = 'party_access'
const ORGANIZER_FILES_COOKIE = 'party_organizer_files'
const FILES_PATH = '/api/files/'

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

/**
 * Whether guests may come in at all. Hooks newer than the schema (a migration reverted by hand) have no field to read:
 * they keep the behaviour the schema was made for, open unless a code is set.
 */
function isPublished(record) {
  if (!record) {
    return false
  }
  return !record.collection().fields.getByName('published') || record.getBool('published')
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

function isTrustedAuth(auth) {
  return !!auth && (auth.isSuperuser() || (auth.collection().name === 'organizers' && isAllowedOrganizer(auth.email())))
}

function isTrusted(e) {
  return isTrustedAuth(e.auth)
}

function accessCookie(e) {
  try {
    // A realtime subscription's event carries its request one level down: read from e.request alone, a guest's
    // cookie was never seen there and every guest subscription was refused.
    return (e.request || e.requestEvent.request).cookie(ACCESS_COOKIE).value
  } catch (_) {
    return ''
  }
}

/** Whether a guest who is not an organizer, holding this access cookie value ('' for none), may come in. */
function guestMayEnter(record, cookie) {
  if (!isPublished(record)) {
    return false
  }
  if (!codeRequired(record)) {
    return true
  }
  return cookie !== '' && $security.equal(cookie, accessToken(record))
}

/** Takes a realtime client the gate no longer lets in off everything it subscribed to. */
function dropShutOutSubscriptions(client, record) {
  if (isTrustedAuth(client.get('auth')) || guestMayEnter(record, client.get('partyAccess') || '')) {
    return
  }
  const shut = Object.keys(client.subscriptions())
  if (shut.length) {
    client.unsubscribe(...shut)
  }
}

function hasAccess(e) {
  return isTrusted(e) || guestMayEnter(accessRecord(e.app), accessCookie(e))
}

// Everything under /api/ is closed to guests until they enter the shared code, except what the
// code screen and the organizers' login need. The realtime connection stays open because a
// browser's EventSource cannot send an organizer's token, which only comes with a subscription;
// its subscriptions are checked in guard.pb.js.
function mayCallApi(e) {
  const path = e.request.url.path
  dropRemovedOrganizer(e)
  for (const pattern of [
    /^\/api\/health$/,
    /^\/api\/party\/access$/,
    /^\/api\/realtime$/,
    /^\/api\/collections\/(organizers|_superusers)\/(auth-|request-|confirm-)/,
  ]) {
    if (pattern.test(path)) {
      return true
    }
  }
  if (hasAccess(e)) {
    return true
  }
  if (path.indexOf(FILES_PATH) === 0 && organizerFilesCookieValid(e)) {
    return true
  }
  // A file token goes where a header cannot: an <img>, or a backup the PocketBase admin downloads. PocketBase then
  // checks it is allowed to read that file; here it only has to be a real token.
  const fileToken = e.request.url.query().get('token')
  if ((path.indexOf('/api/files/') === 0 || path.indexOf('/api/backups/') === 0) && fileToken) {
    try {
      e.app.findAuthRecordByToken(fileToken, 'file')
      return true
    } catch (_) {}
  }
  return false
}

/**
 * An <img> sends no Authorization header, so an organizer who never typed the guest code, or who looks at a site still
 * closed to guests, would see every image refused. Their auth token, set as a cookie that only goes with file
 * requests, lets those through the gate; PocketBase still asks for a file token on a protected file.
 */
function grantOrganizerFiles(e) {
  e.setCookie(new Cookie({
    name: ORGANIZER_FILES_COOKIE,
    value: e.token,
    path: FILES_PATH,
    maxAge: e.record.collection().authToken.duration,
    httpOnly: true,
    secure: appUrl().indexOf('https://') === 0,
    sameSite: 2,
  }))
}

function organizerFilesCookieValid(e) {
  try {
    return isTrustedAuth(e.app.findAuthRecordByToken(e.request.cookie(ORGANIZER_FILES_COOKIE).value, 'auth'))
  } catch (_) {
    return false
  }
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

module.exports = { normalizeCode, accessRecord, codeRequired, isPublished, dropRemovedOrganizer, isTrustedAuth, isTrusted, accessCookie, guestMayEnter, dropShutOutSubscriptions, hasAccess, mayCallApi, grantAccess, grantOrganizerFiles }
