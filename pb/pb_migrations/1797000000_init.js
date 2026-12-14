/// <reference path="../pb_data/types.d.ts" />

const ORGA = '@request.auth.collectionName = "organizers"'

migrate((app) => {
  const organizers = new Collection({
    type: 'auth',
    name: 'organizers',
    listRule: 'id = @request.auth.id',
    viewRule: 'id = @request.auth.id',
    createRule: null,
    updateRule: null,
    deleteRule: null,
    fields: [
      { type: 'text', name: 'name', max: 80 },
    ],
  })
  organizers.passwordAuth.enabled = false
  organizers.oauth2.enabled = true
  app.save(organizers)

  const site = new Collection({
    type: 'base',
    name: 'site',
    listRule: '',
    viewRule: '',
    createRule: null,
    updateRule: ORGA,
    deleteRule: null,
    fields: [
      { type: 'json', name: 'config', maxSize: 200000 },
      { type: 'file', name: 'hero', maxSelect: 1, maxSize: 15000000, mimeTypes: ['image/jpeg', 'image/png', 'image/webp'], thumbs: ['800x0'] },
      { type: 'file', name: 'face', maxSelect: 1, maxSize: 5000000, mimeTypes: ['image/png', 'image/webp'], thumbs: ['256x256f'] },
      { type: 'file', name: 'wink', maxSelect: 1, maxSize: 5000000, mimeTypes: ['image/png', 'image/webp', 'image/jpeg'], thumbs: ['512x512f'] },
      { type: 'autodate', name: 'updated', onCreate: true, onUpdate: true },
    ],
  })
  app.save(site)

  const rsvps = new Collection({
    type: 'base',
    name: 'rsvps',
    listRule: ORGA,
    viewRule: ORGA,
    createRule: null,
    updateRule: ORGA,
    deleteRule: ORGA,
    fields: [
      { type: 'text', name: 'firstName', required: true, max: 60 },
      { type: 'text', name: 'lastName', max: 60 },
      { type: 'text', name: 'contact', max: 120 },
      { type: 'select', name: 'presence', required: true, maxSelect: 1, values: ['oui', 'non', 'peut'] },
      { type: 'number', name: 'guests', min: 0, max: 5, onlyInt: true },
      { type: 'text', name: 'guestNames', max: 200 },
      { type: 'text', name: 'diet', max: 200 },
      { type: 'bool', name: 'lodging' },
      { type: 'bool', name: 'carpoolOffer' },
      { type: 'bool', name: 'carpoolNeed' },
      { type: 'text', name: 'song', max: 120 },
      { type: 'text', name: 'message', max: 2000 },
      { type: 'text', name: 'token', hidden: true, max: 64 },
      { type: 'autodate', name: 'created', onCreate: true },
      { type: 'autodate', name: 'updated', onCreate: true, onUpdate: true },
    ],
    indexes: ['CREATE UNIQUE INDEX idx_rsvps_token ON rsvps (token)'],
  })
  app.save(rsvps)

  const photos = new Collection({
    type: 'base',
    name: 'photos',
    listRule: `status = "approved" || ${ORGA}`,
    viewRule: `status = "approved" || ${ORGA}`,
    createRule: `${ORGA} || (@request.body.status = "pending" && @request.body.sort:isset = false)`,
    updateRule: ORGA,
    deleteRule: ORGA,
    fields: [
      { type: 'file', name: 'image', required: true, maxSelect: 1, maxSize: 15000000, mimeTypes: ['image/jpeg', 'image/png', 'image/webp'], thumbs: ['480x0', '1200x0'] },
      { type: 'text', name: 'year', max: 10 },
      { type: 'text', name: 'caption', max: 200 },
      { type: 'select', name: 'era', maxSelect: 1, values: ['debuts', 'chouchous', 'ado', 'adulte', 'soiree'] },
      { type: 'select', name: 'status', required: true, maxSelect: 1, values: ['approved', 'pending', 'rejected'] },
      { type: 'text', name: 'submittedBy', max: 80 },
      { type: 'number', name: 'sort', onlyInt: true },
      { type: 'autodate', name: 'created', onCreate: true },
    ],
  })
  app.save(photos)

  const scores = new Collection({
    type: 'base',
    name: 'scores',
    listRule: `hidden = false || ${ORGA}`,
    viewRule: `hidden = false || ${ORGA}`,
    createRule: '@request.body.hidden:isset = false && ((@request.body.game = "tape" && @request.body.score <= 150) || (@request.body.game = "attrape" && @request.body.score <= 400))',
    updateRule: ORGA,
    deleteRule: ORGA,
    fields: [
      { type: 'select', name: 'game', required: true, maxSelect: 1, values: ['tape', 'attrape'] },
      { type: 'text', name: 'name', required: true, max: 24 },
      { type: 'number', name: 'score', min: 0, max: 400, onlyInt: true },
      { type: 'bool', name: 'hidden' },
      { type: 'autodate', name: 'created', onCreate: true },
    ],
    indexes: ['CREATE INDEX idx_scores_game ON scores (game, score)'],
  })
  app.save(scores)

  const record = new Record(site)
  record.set('config', {
    person: { name: '', pronoun: 'elle', birthYear: null, age: 30 },
    brand: { name: '', logo: '' },
    theme: { ground: '#F3EEFF', ink: '#1B1033', pink: '#FF4F9A', sun: '#FFD23F', plum: '#5B2A86', lilac: '#E4D9FF' },
    eras: null,
    layout: {},
    texts: {},
    eventDate: '',
    dateLabel: '',
    startLabel: '',
    endLabel: '',
    venueName: '',
    address: '',
    city: '',
    mapsUrl: '',
    wazeUrl: '',
    dressCode: '',
    dressCodeText: '',
    rsvpDeadline: '',
    signature: '',
    contacts: [],
    infoItems: [],
    program: [],
    quotes: [],
    quiz: [],
    hostRecord: { tape: null, attrape: null },
    games: { tape: true, attrape: true, memory: true, quiz: true, habille: true },
    jokes: { headRain: true, warning: true },
    rsvp: { maybe: true, maybeDeadline: '', form: null },
    messagesRevealDate: '',
  })
  app.save(record)

  const settings = app.settings()
  settings.meta.appName = 'Fête'
  settings.rateLimits.enabled = true
  settings.rateLimits.rules = [
    { label: 'POST /api/party/rsvp', audience: '', duration: 600, maxRequests: 10 },
    { label: 'PATCH /api/party/rsvp/', audience: '', duration: 600, maxRequests: 20 },
    { label: 'GET /api/party/rsvp/', audience: '', duration: 60, maxRequests: 20 },
    { label: 'scores:create', audience: '', duration: 60, maxRequests: 10 },
    { label: 'photos:create', audience: '@guest', duration: 3600, maxRequests: 10 },
    { label: '*:auth', audience: '', duration: 60, maxRequests: 10 },
    { label: '/api/', audience: '', duration: 10, maxRequests: 150 },
  ]
  app.save(settings)
}, (app) => {
  for (const name of ['scores', 'photos', 'rsvps', 'site', 'organizers']) {
    app.delete(app.findCollectionByNameOrId(name))
  }
})
