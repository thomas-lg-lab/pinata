/// <reference path="../pb_data/types.d.ts" />

// Ten code attempts in 5 minutes per address counted the right codes too: on a venue's Wi-Fi, or a mobile network that
// puts many phones behind one address, the eleventh guest waited 5 minutes. Wrong codes are now counted per address in
// pb_hooks/lib/limits.js; this rule stays as the ceiling of all attempts from one address. A value changed in the admin
// is kept.
const LABEL = 'POST /api/party/access'

function move(app, from, to) {
  const settings = app.settings()
  for (const rule of settings.rateLimits.rules) {
    if (rule.label === LABEL && rule.maxRequests === from) {
      rule.maxRequests = to
    }
  }
  app.save(settings)
}

migrate((app) => move(app, 10, 100), (app) => move(app, 100, 10))
