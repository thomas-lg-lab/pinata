/// <reference path="../pb_data/types.d.ts" />

// Runs after the credentials were checked and before any token is sent: password, OAuth2 and refresh all pass here.
onRecordAuthRequest((e) => {
  const { isAllowedOrganizer } = require(`${__hooks}/lib/env.js`)
  const { message } = require(`${__hooks}/lib/texts.js`)
  if (!e.record || !isAllowedOrganizer(e.record.email())) {
    throw new ForbiddenError(message(e.app, 'notOrganizer', e))
  }
  require(`${__hooks}/lib/access.js`).grantOrganizerFiles(e)
  e.next()
}, 'organizers')

onRecordAuthWithOAuth2Request((e) => {
  const { organizerEmails } = require(`${__hooks}/lib/env.js`)
  const { message } = require(`${__hooks}/lib/texts.js`)
  const email = ((e.oAuth2User && e.oAuth2User.email) || '').toLowerCase()
  if (email === '' || organizerEmails().indexOf(email) === -1) {
    throw new ForbiddenError(message(e.app, 'notOrganizer', e))
  }
  if (e.isNewRecord && e.oAuth2User.name) {
    // createData is null unless the client sent some, so it cannot be filled in place.
    e.createData = Object.assign({}, e.createData || {}, { name: e.oAuth2User.name.slice(0, 80) })
  }
  e.next()
}, 'organizers')
