const OBJECTS = ['person', 'brand', 'theme', 'layout', 'tr', 'texts', 'hostRecord', 'jokes', 'games', 'rsvp', 'pages']
const ARRAYS = ['langs', 'contacts', 'infoItems', 'program', 'quotes', 'quiz']
const STRINGS = [
  'lang', 'eventDate', 'timeZone', 'dateLabel', 'startLabel', 'endLabel', 'venueName', 'address', 'city', 'mapsUrl', 'wazeUrl',
  'dressCode', 'dressCodeText', 'rsvpDeadline', 'signature', 'messagesRevealDate',
]

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/**
 * The first key of the site config with the wrong type, '' when it is sound. A missing key is fine (the site fills in a
 * default); a wrong type is what stops the server pages and the site from loading at all.
 */
function configProblem(config) {
  if (!isObject(config)) {
    return 'config'
  }
  const has = (key) => Object.prototype.hasOwnProperty.call(config, key)
  for (const key of OBJECTS) {
    if (has(key) && !isObject(config[key])) return key
  }
  for (const key of ARRAYS) {
    if (has(key) && !Array.isArray(config[key])) return key
  }
  for (const key of STRINGS) {
    if (has(key) && typeof config[key] !== 'string') return key
  }
  if (has('eras') && config.eras !== null && !Array.isArray(config.eras)) {
    return 'eras'
  }
  const form = isObject(config.rsvp) ? config.rsvp.form : null
  if (form !== null && form !== undefined && !Array.isArray(form)) {
    return 'rsvp.form'
  }
  return ''
}

module.exports = { configProblem }
