/// <reference path="../pb_data/types.d.ts" />

migrate((app) => {
  const photos = app.findCollectionByNameOrId('photos')
  photos.fields.getByName('status').values = ['approved', 'pending', 'kept', 'rejected']
  app.save(photos)
}, (app) => {
  app.db().newQuery("UPDATE photos SET status = 'pending' WHERE status = 'kept'").execute()
  const photos = app.findCollectionByNameOrId('photos')
  photos.fields.getByName('status').values = ['approved', 'pending', 'rejected']
  app.save(photos)
})
