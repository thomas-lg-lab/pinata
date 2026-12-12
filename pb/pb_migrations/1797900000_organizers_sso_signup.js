/// <reference path="../pb_data/types.d.ts" />

// A first SSO login creates the organizer account, and PocketBase checks createRule for it.
// Only that path may create one: the OAuth2 hook has already checked ORGANIZER_EMAILS.
migrate((app) => {
  const organizers = app.findCollectionByNameOrId('organizers')
  organizers.createRule = '@request.context = "oauth2"'
  app.save(organizers)
}, (app) => {
  const organizers = app.findCollectionByNameOrId('organizers')
  organizers.createRule = null
  app.save(organizers)
})
