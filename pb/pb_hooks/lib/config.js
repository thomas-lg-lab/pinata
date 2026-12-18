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
  // The values the site reads without a guard: a wrong type there breaks every page as surely as a top-level one.
  const items = { langs: 'string', quotes: 'string', contacts: 'object', infoItems: 'object', program: 'object', quiz: 'object' }
  for (const key of Object.keys(items)) {
    const bad = (config[key] || []).some((item) => (items[key] === 'string' ? typeof item !== 'string' : !isObject(item)))
    if (bad) return key
  }
  if (Array.isArray(form) && form.some((item) => !isObject(item))) {
    return 'rsvp.form'
  }
  // An answer is stored as an option's id: ids that are missing, repeated or out of line with the options would file
  // answers under the wrong option.
  const badIds = (item) => {
    if (!Object.prototype.hasOwnProperty.call(item, 'optionIds')) return false
    const ids = item.optionIds
    const options = Array.isArray(item.options) ? item.options : []
    return !Array.isArray(ids) || ids.length !== options.length || ids.some((id) => typeof id !== 'string' || id === '') || ids.some((id, i) => ids.indexOf(id) !== i)
  }
  if (Array.isArray(form) && form.some(badIds)) {
    return 'rsvp.form'
  }
  if (Array.isArray(config.eras) && config.eras.some((item) => !isObject(item))) {
    return 'eras'
  }
  if (isObject(config.person) && Object.prototype.hasOwnProperty.call(config.person, 'name') && typeof config.person.name !== 'string') {
    return 'person.name'
  }
  return ''
}

module.exports = { configProblem }
