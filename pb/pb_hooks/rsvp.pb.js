/// <reference path="../pb_data/types.d.ts" />

routerAdd('POST', '/api/party/rsvp', (e) => {
  const { applyRsvp, publicRsvp, findByToken, queueEditLink } = require(`${__hooks}/lib/rsvp.js`)
  const { message } = require(`${__hooks}/lib/texts.js`)
  const body = e.requestInfo().body
  if (body.website) {
    // The guest sees a success either way: without this line, a browser extension filling the hidden field would
    // lose real replies with no trace for the organizers.
    require(`${__hooks}/lib/log.js`).warn(e.app, 'A reply was dropped: the hidden field that only robots fill was filled. If guests say their reply is missing, a browser extension may be filling it.')
    return e.json(200, { token: $security.randomString(32) })
  }
  const record = new Record(e.app.findCollectionByNameOrId('rsvps'))
  applyRsvp(e.app, record, body)
  record.set('token', $security.randomString(32))
  e.app.save(record)
  queueEditLink(e.app, record)
  return e.json(200, { token: record.getString('token') })
})

// The reply's token travels in a header, never in the address: an address ends up in the request log of the server
// and of the proxy in front of it, and whoever reads a token there can edit the reply.
routerAdd('GET', '/api/party/rsvp/mine', (e) => {
  const { applyRsvp, publicRsvp, findByToken, queueEditLink } = require(`${__hooks}/lib/rsvp.js`)
  const { message } = require(`${__hooks}/lib/texts.js`)
  const record = findByToken(e.app, e.request.header.get('X-Reply-Token'))
  if (!record) {
    throw new NotFoundError(message(e.app, 'unknownLink', e))
  }
  return e.json(200, publicRsvp(record))
})

routerAdd('PATCH', '/api/party/rsvp/mine', (e) => {
  const { applyRsvp, publicRsvp, findByToken, queueEditLink } = require(`${__hooks}/lib/rsvp.js`)
  const { message } = require(`${__hooks}/lib/texts.js`)
  const record = findByToken(e.app, e.request.header.get('X-Reply-Token'))
  if (!record) {
    throw new NotFoundError(message(e.app, 'unknownLink', e))
  }
  applyRsvp(e.app, record, e.requestInfo().body)
  e.app.save(record)
  return e.json(200, publicRsvp(record))
})

cronAdd('pinataReplyMails', '* * * * *', () => {
  require(`${__hooks}/lib/rsvp.js`).sendQueuedLinks($app)
})

onTerminate((e) => {
  // Every command ends here, `superuser upsert` included: when the hooks cannot load (texts not built), an error
  // thrown from this handler would make that command fail.
  try {
    require(`${__hooks}/lib/rsvp.js`).warnOfLostLinks(e.app)
  } catch (_) {}
  return e.next()
})
