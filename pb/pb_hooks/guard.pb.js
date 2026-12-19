/// <reference path="../pb_data/types.d.ts" />

routerUse((e) => {
  const path = e.request.url.path
  const headers = e.response.header()
  headers.set('X-Robots-Tag', 'noindex, nofollow')
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('Referrer-Policy', 'same-origin')
  const adminClosed = $os.getenv('PARTY_DISABLE_ADMIN_UI') === '1'
  // Hiding the admin pages alone left their API open to password guessing; the CLI still manages superusers.
  if (adminClosed && (path.indexOf('/_/') === 0 || path.indexOf('/api/collections/_superusers/') === 0)) {
    throw new NotFoundError()
  }
  if (path.indexOf('/_/') === 0) {
    return e.next()
  }
  // PocketBase answers CORS with * whatever the site's address. The site calls its own origin only, so another
  // origin gets no permission to read the answers. Preflight requests are answered before this hook and keep *.
  const { appUrl } = require(`${__hooks}/lib/env.js`)
  const origin = appUrl().replace(/^(https?:\/\/[^/]+).*$/, '$1')
  if (origin && headers.get('Access-Control-Allow-Origin')) {
    headers.set('Access-Control-Allow-Origin', origin)
    if (headers.values('Vary').join(',').indexOf('Origin') === -1) {
      headers.add('Vary', 'Origin')
    }
  }
  headers.set('X-Frame-Options', 'SAMEORIGIN')
  headers.set('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'")
  return e.next()
})

// Everything under /api/ is closed to guests until they enter the shared code, except what the
// code screen and the organizers' login need. The realtime connection stays open because the
// OIDC popup reports back through it; its subscriptions are checked in the hook below.
routerUse((e) => {
  const path = e.request.url.path
  if (path.indexOf('/api/') !== 0) {
    return e.next()
  }
  const { dropRemovedOrganizer, hasAccess } = require(`${__hooks}/lib/access.js`)
  dropRemovedOrganizer(e)
  for (const pattern of [
    /^\/api\/health$/,
    /^\/api\/party\/access$/,
    /^\/api\/oauth2-redirect$/,
    /^\/api\/realtime$/,
    /^\/api\/collections\/(organizers|_superusers)\/(auth-|request-|confirm-)/,
  ]) {
    if (pattern.test(path)) {
      return e.next()
    }
  }
  const { message } = require(`${__hooks}/lib/texts.js`)
  if (hasAccess(e)) {
    return e.next()
  }
  // A file token goes where a header cannot: an <img>, or a backup the PocketBase admin downloads. PocketBase then
  // checks it is allowed to read that file; here it only has to be a real token.
  const fileToken = e.request.url.query().get('token')
  if ((path.indexOf('/api/files/') === 0 || path.indexOf('/api/backups/') === 0) && fileToken) {
    try {
      e.app.findAuthRecordByToken(fileToken, 'file')
      return e.next()
    } catch (_) {}
  }
  return e.json(403, { status: 403, message: message(e.app, 'accessRequired', e), data: { access: 'required' } })
})

onRealtimeSubscribeRequest((e) => {
  const { accessCookie, hasAccess } = require(`${__hooks}/lib/access.js`)
  const { message } = require(`${__hooks}/lib/texts.js`)
  const onlyOAuth = e.subscriptions.every((s) => s === '@oauth2')
  if (!onlyOAuth && !hasAccess(e)) {
    throw new ForbiddenError(message(e.app, 'accessRequired', e))
  }
  e.client.set('partyAccess', accessCookie(e))
  e.next()
})

// A guest's subscriptions were checked against the gate when they were made: once the site closes or the code
// changes, an open connection would keep receiving what the guest's cookie no longer opens. Checking here, when the
// gate changes, costs nothing per message while photos stream to the organizers.
function dropShutOutGuests(e) {
  e.next()
  const { accessRecord, guestMayEnter, isTrustedAuth } = require(`${__hooks}/lib/access.js`)
  const record = accessRecord(e.app)
  for (const clients of e.app.subscriptionsBroker().chunkedClients(500)) {
    for (const client of clients) {
      if (isTrustedAuth(client.get('auth')) || guestMayEnter(record, client.get('partyAccess') || '')) {
        continue
      }
      const shut = Object.keys(client.subscriptions()).filter((s) => s !== '@oauth2')
      // With no name, unsubscribe() drops every subscription, the login popup's too.
      if (shut.length) {
        client.unsubscribe(...shut)
      }
    }
  }
}
onRecordAfterUpdateSuccess(dropShutOutGuests, 'access')
onRecordAfterDeleteSuccess(dropShutOutGuests, 'access')

// A connection subscribed while its organizer was still on the list keeps that organizer on it, and the rules of
// every later broadcast are checked against it: without this, taking someone off the list would leave them the
// replies and a new access code for as long as their page stays open.
onRealtimeMessageSend((e) => {
  const { isAllowedOrganizer } = require(`${__hooks}/lib/env.js`)
  const auth = e.client.get('auth')
  if (auth && auth.collection().name === 'organizers' && !isAllowedOrganizer(auth.email())) {
    e.client.unset('auth')
    return
  }
  e.next()
})
