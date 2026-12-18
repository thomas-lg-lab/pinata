/// <reference path="../pb_data/types.d.ts" />

// These rules count per IP address and were sized for one person, but a venue's Wi-Fi is one address: the first guest
// sending 10 photos used up the hour for everybody. The per-person limits moved to pb_hooks/lib/limits.js, which
// counts per device; the rules below stay as the ceiling for one address. A value changed in the admin is kept.
const CEILINGS = [
  ['POST /api/party/access', 10, 60],
  ['POST /api/party/rsvp', 10, 100],
  ['PATCH /api/party/rsvp/', 20, 200],
  ['GET /api/party/rsvp/', 20, 200],
  ['scores:create', 10, 200],
  ['photos:create', 10, 300],
  ['/api/', 150, 600],
]

function move(app, from, to) {
  const settings = app.settings()
  for (const rule of settings.rateLimits.rules) {
    const ceiling = CEILINGS.find((c) => c[0] === rule.label)
    if (ceiling && rule.maxRequests === ceiling[from]) {
      rule.maxRequests = ceiling[to]
    }
  }
  app.save(settings)
}

migrate((app) => move(app, 1, 2), (app) => move(app, 2, 1))
