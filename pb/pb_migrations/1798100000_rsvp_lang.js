/// <reference path="../pb_data/types.d.ts" />

// The language a guest replied in, so the confirmation email goes out in it. Replies made before have none:
// the server then falls back to the party's default language.
migrate((app) => {
  const rsvps = app.findCollectionByNameOrId('rsvps')
  rsvps.fields.add(new SelectField({ name: 'lang', maxSelect: 1, values: ['fr', 'en'] }))
  app.save(rsvps)
}, (app) => {
  const rsvps = app.findCollectionByNameOrId('rsvps')
  rsvps.fields.removeByName('lang')
  app.save(rsvps)
})
