/// <reference path="../../pb_data/types.d.ts" />

const DEVICE_COOKIE = 'party_device'
const PREFIX = 'pinata.limit:'
const SWEEP_EVERY = 10 * 60 * 1000

/**
 * What one guest's device may do. PocketBase counts per IP address only, and a whole venue on one Wi-Fi is one
 * address: these are the limits sized for a person, while the per-address rules of the settings stay as a much higher
 * ceiling against someone who throws the cookie away at each request.
 */
const RULES = [
  { name: 'rsvp:create', method: 'POST', path: /^\/api\/party\/rsvp$/, max: 10, seconds: 600 },
  { name: 'rsvp:edit', method: 'PATCH', path: /^\/api\/party\/rsvp\//, max: 20, seconds: 600 },
  { name: 'rsvp:read', method: 'GET', path: /^\/api\/party\/rsvp\//, max: 20, seconds: 60 },
  { name: 'scores:create', method: 'POST', path: /^\/api\/collections\/scores\/records$/, max: 10, seconds: 60 },
  { name: 'photos:create', method: 'POST', path: /^\/api\/collections\/photos\/records$/, max: 10, seconds: 3600 },
]

/** The device's id, from its cookie or a new one sent with this answer. */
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
 * False once the device has used up the rule's allowance. Two requests of one device arriving together may count as
 * one: the per-address ceiling, which PocketBase counts exactly, is what bounds abuse.
 */
function allowed(e, device) {
  const rule = RULES.find((r) => r.method === e.request.method && r.path.test(e.request.url.path))
  if (!rule) {
    return true
  }
  const store = e.app.store()
  const now = Date.now()
  sweep(store, now)
  const key = PREFIX + rule.name + ':' + device
  const [until, count] = String(store.get(key) || '0:0').split(':').map(Number)
  if (until <= now) {
    store.set(key, (now + rule.seconds * 1000) + ':1')
    return true
  }
  if (count >= rule.max) {
    return false
  }
  store.set(key, until + ':' + (count + 1))
  return true
}

module.exports = { deviceOf, allowed }
