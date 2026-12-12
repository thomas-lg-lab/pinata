/// <reference path="../pb_data/types.d.ts" />

migrate((app) => {
  const rsvps = app.findCollectionByNameOrId('rsvps')
  rsvps.fields.add(new TextField({ name: 'artist', max: 120 }))
  app.save(rsvps)
}, (app) => {
  const rsvps = app.findCollectionByNameOrId('rsvps')
  rsvps.fields.removeByName('artist')
  app.save(rsvps)
})
