/// <reference path="../pb_data/types.d.ts" />

// Gallery eras became an organizer-defined list, so a photo's era can no longer be a fixed select.
migrate((app) => {
  const photos = app.findCollectionByNameOrId('photos')
  photos.fields.add(new TextField({ name: 'era_text', max: 40 }))
  app.save(photos)
  app.db().newQuery('UPDATE photos SET era_text = era').execute()

  const updated = app.findCollectionByNameOrId('photos')
  updated.fields.removeByName('era')
  app.save(updated)

  const renamed = app.findCollectionByNameOrId('photos')
  renamed.fields.getByName('era_text').name = 'era'
  app.save(renamed)
}, (app) => {
  const photos = app.findCollectionByNameOrId('photos')
  photos.fields.add(new SelectField({ name: 'era_select', maxSelect: 1, values: ['debuts', 'chouchous', 'ado', 'adulte', 'soiree'] }))
  app.save(photos)
  app.db().newQuery("UPDATE photos SET era_select = CASE WHEN era IN ('debuts', 'chouchous', 'ado', 'adulte', 'soiree') THEN era ELSE '' END").execute()

  const updated = app.findCollectionByNameOrId('photos')
  updated.fields.removeByName('era')
  app.save(updated)

  const renamed = app.findCollectionByNameOrId('photos')
  renamed.fields.getByName('era_select').name = 'era'
  app.save(renamed)
})
