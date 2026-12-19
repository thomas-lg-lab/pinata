/// <reference path="../../pb_data/types.d.ts" />

const DEVICE_COOKIE = 'party_device'
const PREFIX = 'pinata.limit:'
const SWEEP_EVERY = 10 * 60 * 1000
const MAX_COUNTERS = 20000

/**
 * What one guest's device may do. PocketBase counts per IP address only, and a whole venue on one Wi-Fi is one
 * address: these are the limits sized for a person, while the per-address rules of the settings stay as a much higher
 * ceiling against someone who throws the cookie away at each request.
 */
const PATH_RULES = [
  { name: 'rsvp:create', method: 'POST', path: /^\/api\/party\/rsvp$/, max: 10, seconds: 600 },
  { name: 'rsvp:edit', method: 'PATCH', path: /^\/api\/party\/rsvp\//, max: 20, seconds: 600 },
  { name: 'rsvp:read', method: 'GET', path: /^\/api\/party\/rsvp\//, max: 20, seconds: 60 },
]

// Counted in the collections' own hooks, not on the path: PocketBase also answers to /api/collections/Scores/ and to
// the collection's id, and a rule matching the lowercase name alone was passed by writing the address another way.
const CREATE_RULES = {
  scores: { name: 'scores:create', max: 10, seconds: 60 },
  photos: { name: 'photos:create', max: 10, seconds: 3600 },
}

// The address's own ceiling counts every attempt, right codes too, and a whole venue shares one address: wrong codes
// are counted here, per address, so that guests who know the code keep coming in.
const WRONG_CODE_RULE = { name: 'access:wrong', max: 10, seconds: 300 }

function deviceOf(e) {
  let id = ''
  try {
    id = e.request.cookie(DEVICE_COOKIE).value
  } catch (_) {}
  if (/^[A-Za-z0-9]{32}$/.test(id)) {
    return id
  }
  const { appUrl } = require(`${__hooks}/lib/env.js`)
  id = $security.randomString(32)
  e.setCookie(new Cookie({
    name: DEVICE_COOKIE,
    value: id,
    path: '/',
    maxAge: 60 * 60 * 24 * 180,
    httpOnly: true,
    secure: appUrl().indexOf('https://') === 0,
    sameSite: 2,
  }))
  return id
}

function pathRule(e) {
  return PATH_RULES.find((rule) => rule.method === e.request.method && rule.path.test(e.request.url.path))
}

function sweep(store, now) {
  if (now - (store.get(PREFIX + 'swept') || 0) < SWEEP_EVERY) {
    return
  }
  store.set(PREFIX + 'swept', now)
  const all = store.getAll()
  for (const key in all) {
    if (key.indexOf(PREFIX) === 0 && key !== PREFIX + 'swept' && Number(String(all[key]).split(':')[0]) <= now) {
      store.remove(key)
    }
  }
}

/**
 * Must run after PocketBase's per-address check of the same request, which is what bounds how many counters one
 * address can create. Past MAX_COUNTERS the request passes uncounted: refusing would lock out every new guest.
 */
function spend(e, device, rule) {
  const store = e.app.store()
  const now = Date.now()
  sweep(store, now)
  const key = PREFIX + rule.name + ':' + device
  if (!store.has(key) && store.length() >= MAX_COUNTERS) {
    return true
  }
  let allowed = true
  // setFunc holds the store's lock while it runs: two requests of one device arriving together are both counted.
  store.setFunc(key, (old) => {
    const [until, count] = String(old || '0:0').split(':').map(Number)
    if (until <= now) {
      return (now + rule.seconds * 1000) + ':1'
    }
    if (count >= rule.max) {
      allowed = false
      return old
    }
    return until + ':' + (count + 1)
  })
  return allowed
}

function refund(e, id, rule) {
  const store = e.app.store()
  const key = PREFIX + rule.name + ':' + id
  // spend() lets a request through uncounted past MAX_COUNTERS: there is nothing to give back then.
  if (!store.has(key)) {
    return
  }
  store.setFunc(key, (old) => {
    const [until, count] = String(old || '0:0').split(':').map(Number)
    return until > Date.now() && count > 0 ? until + ':' + (count - 1) : String(old || '0:0')
  })
}

/** Called by the middleware of guard.pb.js once a request is past the access code. */
function limitRequest(e) {
  const { isTrusted } = require(`${__hooks}/lib/access.js`)
  const store = e.app.store()
  // Behind a proxy that is not declared, every guest has the proxy's address and shares one per-address ceiling.
  if (!store.get('pinata.proxyWarned') && e.app.settings().trustedProxy.headers.length === 0 && (e.request.header.get('X-Forwarded-For') || e.request.header.get('X-Real-IP'))) {
    store.set('pinata.proxyWarned', true)
    require(`${__hooks}/lib/log.js`).warn(e.app, 'Requests come through a proxy but TRUSTED_IP_HEADER is not set: all guests count as one address for the rate limits.')
  }
  const device = deviceOf(e)
  // A request without the cookie gets a new one in its answer: the record hooks must count on that same id.
  e.set('pinata.device', device)
  const rule = pathRule(e)
  if (rule && !isTrusted(e) && !spend(e, device, rule)) {
    throw new TooManyRequestsError()
  }
}

module.exports = { CREATE_RULES, WRONG_CODE_RULE, deviceOf, limitRequest, pathRule, refund, spend }
