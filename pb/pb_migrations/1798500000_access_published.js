/// <reference path="../pb_data/types.d.ts" />

// A site with this field off is closed to guests, code or not. An install that already ran opens with it, so that it
// behaves as before; a new install, flagged by bootstrap.pb.js, stays closed until an organizer opens it from the
// backstage.
migrate((app) => {
  const access = app.findCollectionByNameOrId('access')
  access.fields.add(new BoolField({ name: 'published' }))
  app.save(access)
  if (!app.store().has('pinata.newInstall')) {
    app.db().newQuery('UPDATE access SET published = TRUE').execute()
  }
}, (app) => {
  // Without the field, a site is open to anyone with the link, or with its code: a closed one gets a new code nobody
  // knows instead, which an organizer can read and change in the backstage.
  for (const record of app.findAllRecords('access')) {
    if (!record.getBool('published')) {
      record.set('code', $security.randomStringWithAlphabet(12, 'abcdefghijkmnpqrstuvwxyz23456789'))
      record.set('salt', $security.randomString(40))
      app.save(record)
    }
  }
  const access = app.findCollectionByNameOrId('access')
  access.fields.removeByName('published')
  app.save(access)
})
