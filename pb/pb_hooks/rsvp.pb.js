/// <reference path="../pb_data/types.d.ts" />

routerAdd('POST', '/api/party/rsvp', (e) => {
  const { applyRsvp, publicRsvp, findByToken, sendEditLink } = require(`${__hooks}/lib/rsvp.js`)
  const { message } = require(`${__hooks}/lib/texts.js`)
  const body = e.requestInfo().body
  if (body.website) {
    return e.json(200, { token: $security.randomString(32) })
  }
  const record = new Record(e.app.findCollectionByNameOrId('rsvps'))
  applyRsvp(e.app, record, body)
  record.set('token', $security.randomString(32))
  e.app.save(record)
  sendEditLink(e.app, record)
  return e.json(200, { token: record.getString('token') })
})

// The reply's token travels in a header, never in the address: an address ends up in the request log of the server
// and of the proxy in front of it, and whoever reads a token there can edit the reply.
routerAdd('GET', '/api/party/rsvp/mine', (e) => {
  const { applyRsvp, publicRsvp, findByToken, sendEditLink } = require(`${__hooks}/lib/rsvp.js`)
  const { message } = require(`${__hooks}/lib/texts.js`)
  const record = findByToken(e.app, e.request.header.get('X-Reply-Token'))
  if (!record) {
    throw new NotFoundError(message(e.app, 'unknownLink', e))
  }
  return e.json(200, publicRsvp(record))
})

routerAdd('PATCH', '/api/party/rsvp/mine', (e) => {
  const { applyRsvp, publicRsvp, findByToken, sendEditLink } = require(`${__hooks}/lib/rsvp.js`)
  const { message } = require(`${__hooks}/lib/texts.js`)
  const record = findByToken(e.app, e.request.header.get('X-Reply-Token'))
  if (!record) {
    throw new NotFoundError(message(e.app, 'unknownLink', e))
  }
  applyRsvp(e.app, record, e.requestInfo().body)
  e.app.save(record)
  return e.json(200, publicRsvp(record))
})
