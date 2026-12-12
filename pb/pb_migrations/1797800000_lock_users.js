/// <reference path="../pb_data/types.d.ts" />

// PocketBase ships a "users" collection open to public sign-up. The site never uses it, so
// anyone could otherwise create an account and upload files.
migrate((app) => {
  let users
  try {
    users = app.findCollectionByNameOrId('users')
  } catch (_) {
    return
  }
  users.listRule = null
  users.viewRule = null
  users.createRule = null
  users.updateRule = null
  users.deleteRule = null
  users.passwordAuth.enabled = false
  users.oauth2.enabled = false
  users.otp.enabled = false
  app.save(users)
}, (app) => {
  let users
  try {
    users = app.findCollectionByNameOrId('users')
  } catch (_) {
    return
  }
  users.listRule = 'id = @request.auth.id'
  users.viewRule = 'id = @request.auth.id'
  users.createRule = ''
  users.updateRule = 'id = @request.auth.id'
  users.deleteRule = 'id = @request.auth.id'
  users.passwordAuth.enabled = true
  app.save(users)
})
