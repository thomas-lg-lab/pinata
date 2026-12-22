/// <reference path="../pb_data/types.d.ts" />

// One middleware for every request, files included. PocketBase lends each JS middleware a runtime of its pool and
// keeps it until the handlers after it return: with three chained here, a gallery opened by a hundred phones went past
// the pool, and every runtime made beyond it took a few MB, past the container's memory limit.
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
  // The site's pages are #/ routes and the server answers 404 for a missing file. A page typed without its hash
  // (party.example/backstage) is sent to the route it names rather than to a bare 404; a path with an extension is
  // a file and keeps its 404.
  if (e.request.method === 'GET' && path !== '/' && path !== '/healthz' && path.indexOf('/api/') !== 0 && path.split('/').pop().indexOf('.') === -1) {
    return e.redirect(302, '/#' + path.replace(/\/+$/, ''))
  }
  if (path.indexOf('/assets/') === 0) {
    // Vite names every file under /assets/ after a hash of its content, so a new build is a new name and a browser
    // may keep these for good; the other files (favicon, robots.txt) keep asking each time.
    headers.set('Cache-Control', 'public, max-age=31536000, immutable')
    try {
      return e.next()
    } catch (err) {
      // A missing file must not be remembered for a year.
      headers.del('Cache-Control')
      throw err
    }
  }
  if (path.indexOf('/api/') !== 0) {
    return e.next()
  }
  // The organizers' login goes to the identity provider in the page itself. PocketBase's own handler would hand the
  // code to a popup's realtime channel, then send the browser to its admin pages, which most installs close (a proxy
  // rule, PARTY_DISABLE_ADMIN_UI): the provider's answer goes back to the login page instead, which swaps the code.
  if (e.request.method === 'GET' && path === '/api/oauth2-redirect') {
    const from = e.request.url.query()
    const back = ['code', 'state', 'error'].filter((key) => from.get(key)).map((key) => `${key}=${encodeURIComponent(from.get(key))}`)
    return e.redirect(302, `/?${back.join('&')}#/backstage`)
  }
  const { mayCallApi } = require(`${__hooks}/lib/access.js`)
  if (!mayCallApi(e)) {
    const { message } = require(`${__hooks}/lib/texts.js`)
    return e.json(403, { status: 403, message: message(e.app, 'accessRequired', e), data: { access: 'required' } })
  }
  // Only people past the access code spend an allowance.
  const { limitRequest } = require(`${__hooks}/lib/limits.js`)
  limitRequest(e)
  return e.next()
})

onRealtimeSubscribeRequest((e) => {
  const { accessCookie, accessRecord, dropShutOutSubscriptions, hasAccess } = require(`${__hooks}/lib/access.js`)
  const { message } = require(`${__hooks}/lib/texts.js`)
  if (!hasAccess(e)) {
    throw new ForbiddenError(message(e.app, 'accessRequired', e))
  }
  e.client.set('partyAccess', accessCookie(e))
  e.next()
  // A save of the access record between the check above and e.next() walked the clients while this one had no
  // subscription yet to drop.
  dropShutOutSubscriptions(e.client, accessRecord(e.app))
})

// A guest's subscriptions were checked against the gate when they were made: once the site closes or the code
// changes, an open connection would keep receiving what the guest's cookie no longer opens. Checking here, when the
// gate changes, costs nothing per message while photos stream to the organizers.
function dropShutOutGuests(e) {
  e.next()
  const { accessRecord, dropShutOutSubscriptions } = require(`${__hooks}/lib/access.js`)
  const record = accessRecord(e.app)
  for (const clients of e.app.subscriptionsBroker().chunkedClients(500)) {
    for (const client of clients) {
      dropShutOutSubscriptions(client, record)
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
