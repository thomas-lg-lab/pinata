/// <reference path="../pb_data/types.d.ts" />

migrate((app) => {
  const rsvps = app.findCollectionByNameOrId('rsvps')
  rsvps.fields.add(new JSONField({ name: 'answers', maxSize: 20000 }))
  app.save(rsvps)
}, (app) => {
  const rsvps = app.findCollectionByNameOrId('rsvps')
  rsvps.fields.removeByName('answers')
  app.save(rsvps)
})
