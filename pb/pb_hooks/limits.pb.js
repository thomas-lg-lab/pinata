/// <reference path="../pb_data/types.d.ts" />

// Runs after the guard (hook files load in name order), so only people past the access code spend an allowance.
routerUse((e) => {
  if (e.request.url.path.indexOf('/api/') !== 0) {
    return e.next()
  }
  const { deviceOf, allowed } = require(`${__hooks}/lib/limits.js`)
  const { isTrusted } = require(`${__hooks}/lib/access.js`)
  const store = e.app.store()
  // Behind a proxy that is not declared, every guest has the proxy's address and shares one per-address ceiling.
  if (!store.get('pinata.proxyWarned') && e.app.settings().trustedProxy.headers.length === 0 && (e.request.header.get('X-Forwarded-For') || e.request.header.get('X-Real-IP'))) {
    store.set('pinata.proxyWarned', true)
    require(`${__hooks}/lib/log.js`).warn(e.app, 'Requests come through a proxy but TRUSTED_IP_HEADER is not set: all guests count as one address for the rate limits.')
  }
  const device = deviceOf(e)
  if (!isTrusted(e) && !allowed(e, device)) {
    throw new TooManyRequestsError()
  }
  return e.next()
})
