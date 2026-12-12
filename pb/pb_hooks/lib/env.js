/// <reference path="../../pb_data/types.d.ts" />

function env(name, fallback) {
  const value = $os.getenv(name)
  return value === '' ? fallback : value
}

function readSecret(name) {
  const file = $os.getenv(name + '_FILE')
  if (file) {
    return toString($os.readFile(file)).trim()
  }
  return $os.getenv(name)
}

function organizerEmails() {
  return env('ORGANIZER_EMAILS', '').toLowerCase().split(',').map((s) => s.trim()).filter((s) => s !== '')
}

/** With no list configured (password login on a dev machine) every organizer account is trusted. */
function isAllowedOrganizer(email) {
  const allowed = organizerEmails()
  return allowed.length === 0 || allowed.indexOf((email || '').toLowerCase()) !== -1
}

module.exports = { env, readSecret, organizerEmails, isAllowedOrganizer }
