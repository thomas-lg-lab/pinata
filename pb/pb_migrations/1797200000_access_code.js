/// <reference path="../pb_data/types.d.ts" />

const ORGA = '@request.auth.collectionName = "organizers"'
const LABEL = 'POST /api/party/access'

migrate((app) => {
  const access = new Collection({
    type: 'base',
    name: 'access',
    listRule: ORGA,
    viewRule: ORGA,
    createRule: null,
    updateRule: ORGA,
    deleteRule: null,
    fields: [
      { type: 'text', name: 'code', max: 60 },
      { type: 'text', name: 'salt', hidden: true, max: 64 },
    ],
  })
  app.save(access)

  const record = new Record(access)
  record.set('code', '')
  record.set('salt', $security.randomString(40))
  app.save(record)

  const settings = app.settings()
  if (!settings.rateLimits.rules.some((r) => r.label === LABEL)) {
    settings.rateLimits.rules = [{ label: LABEL, audience: '', duration: 300, maxRequests: 10 }].concat(settings.rateLimits.rules)
    app.save(settings)
  }
}, (app) => {
  app.delete(app.findCollectionByNameOrId('access'))
  const settings = app.settings()
  settings.rateLimits.rules = settings.rateLimits.rules.filter((r) => r.label !== LABEL)
  app.save(settings)
})
