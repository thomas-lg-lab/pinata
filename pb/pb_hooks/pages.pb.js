/// <reference path="../pb_data/types.d.ts" />

// Guests may send photos only while the organizers keep the gallery and its sending form on
// (Organizers' area, The party, What guests see). Hiding the form is not enough: this refuses the
// request itself. Organizers still upload from the backstage.
onRecordCreateRequest((e) => {
  const { isTrusted } = require(`${__hooks}/lib/access.js`)
  const { message, siteConfig } = require(`${__hooks}/lib/texts.js`)
  if (isTrusted(e)) {
    return e.next()
  }
  const pages = siteConfig(e.app).config.pages || {}
  if (pages.gallery === false || pages.photoUpload === false) {
    throw new ForbiddenError(message(e.app, 'photosClosed', e))
  }
  return e.next()
}, 'photos')
