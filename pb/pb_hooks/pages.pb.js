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
    const text = message(e.app, 'photosClosed', e)
    throw new ForbiddenError(text, { image: new ValidationError('photos_closed', text) })
  }
  return e.next()
}, 'photos')

// PocketBase checks what a file contains and keeps the extension it was sent with: a real image named photo.html
// was stored under that name, and "Download" in the backstage then saved an .html file a guest had chosen.
function refuseOtherExtensions(e) {
  for (const file of e.record.getUnsavedFiles('image')) {
    if (!/\.(jpe?g|png|webp)$/i.test(file.name)) {
      const text = 'The file must be a JPEG, PNG or WebP image.'
      throw new BadRequestError(text, { image: new ValidationError('validation_invalid_mime_type', text) })
    }
  }
  return e.next()
}
onRecordCreateRequest(refuseOtherExtensions, 'photos')
onRecordUpdateRequest(refuseOtherExtensions, 'photos')

// Image files are public by URL in PocketBase, whatever the record's rules: without this, a pending or rejected photo
// stayed reachable by anyone holding its link. An <img> request carries no Authorization header, so the backstage
// adds a short-lived file token (?token=) for the photos guests cannot see.
onFileDownloadRequest((e) => {
  // A photo taken off the site leaves the gallery at once, since the list comes from the API: a browser that keeps
  // the file for a day only keeps what its owner already saw, and saves a request per photo on each visit. Photos
  // shown to organizers alone ask again each time.
  const approved = !!e.record && e.record.getString('status') === 'approved'
  e.requestEvent.response.header().set('Cache-Control', approved ? 'private, max-age=86400' : 'no-cache')
  if (!e.record || approved) {
    return e.next()
  }
  const token = e.requestInfo().query['token']
  let viewer = null
  try {
    viewer = token ? e.app.findAuthRecordByToken(token, 'file') : null
  } catch (_) {}
  const { isAllowedOrganizer } = require(`${__hooks}/lib/env.js`)
  const trusted = !!viewer && (viewer.isSuperuser() || (viewer.collection().name === 'organizers' && isAllowedOrganizer(viewer.email())))
  if (!trusted) {
    throw new NotFoundError()
  }
  return e.next()
}, 'photos')
