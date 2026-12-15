/// <reference path="../pb_data/types.d.ts" />

// The /api/ rule (150 requests in 10 s per IP) also counted image files: a full gallery, or guests sharing the venue's
// Wi-Fi behind one address, ran into it. Files get a quota of their own; thumbnails are generated once, then served.
const LABEL = 'GET /api/files/'

migrate((app) => {
  const settings = app.settings()
  if (!settings.rateLimits.rules.some((r) => r.label === LABEL)) {
    settings.rateLimits.rules = [{ label: LABEL, audience: '', duration: 10, maxRequests: 1000 }].concat(settings.rateLimits.rules)
    app.save(settings)
  }
}, (app) => {
  const settings = app.settings()
  settings.rateLimits.rules = settings.rateLimits.rules.filter((r) => r.label !== LABEL)
  app.save(settings)
})
