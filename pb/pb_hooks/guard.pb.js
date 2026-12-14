/// <reference path="../pb_data/types.d.ts" />

routerUse((e) => {
  const path = e.request.url.path
  const headers = e.response.header()
  headers.set('X-Robots-Tag', 'noindex, nofollow')
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('Referrer-Policy', 'same-origin')
  if (path.indexOf('/_/') === 0) {
    if ($os.getenv('PARTY_DISABLE_ADMIN_UI') === '1') {
      throw new NotFoundError()
    }
    return e.next()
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
  const { hasAccess } = require(`${__hooks}/lib/access.js`)
  const { message } = require(`${__hooks}/lib/texts.js`)
  if (hasAccess(e)) {
    return e.next()
  }
  const fileToken = e.request.url.query().get('token')
  if (path.indexOf('/api/files/') === 0 && fileToken) {
    try {
      e.app.findAuthRecordByToken(fileToken, 'file')
      return e.next()
    } catch (_) {}
  }
  return e.json(403, { status: 403, message: message(e.app, 'accessRequired', e), data: { access: 'required' } })
})

onRealtimeSubscribeRequest((e) => {
  const { hasAccess } = require(`${__hooks}/lib/access.js`)
  const { message } = require(`${__hooks}/lib/texts.js`)
  const onlyOAuth = e.subscriptions.every((s) => s.indexOf('@oauth2') === 0)
  if (!onlyOAuth && !hasAccess(e)) {
    throw new ForbiddenError(message(e.app, 'accessRequired', e))
  }
  e.next()
})
