/// <reference path="../../pb_data/types.d.ts" />

const log = require(`${__hooks}/lib/log.js`)

function env(name, fallback) {
  const value = $os.getenv(name)
  return value === '' ? fallback : value
}

/**
 * NAME, or the content of the file NAME_FILE names. A file that is not there yet reads as empty: a cluster may
 * mount the secret after the app has started, and the app must start without it.
 */
function readSecret(name) {
  const file = $os.getenv(name + '_FILE')
  if (!file) {
    return $os.getenv(name)
  }
  try {
    return toString($os.readFile(file)).trim()
  } catch (err) {
    log.warn($app, 'Secret file not readable, treated as empty', { variable: name + '_FILE', error: err })
    return ''
  }
}

/**
 * APP_URL, else the Application URL typed in the PocketBase admin (Settings), but never PocketBase's own default:
 * that setting cannot be empty and defaults to localhost, which no guest can reach.
 */
function appUrl() {
  const fromEnv = env('APP_URL', '').trim()
  const url = (fromEnv || String($app.settings().meta.appURL || '').trim())
    .replace(/\/+$/, '')
    .replace(/^https?:\/\//i, (scheme) => scheme.toLowerCase())
  if (!fromEnv && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(url)) {
    return ''
  }
  return url
}

function organizerEmailsConfigured() {
  return $os.getenv('ORGANIZER_EMAILS') !== '' || $os.getenv('ORGANIZER_EMAILS_FILE') !== ''
}

function organizerEmails() {
  return readSecret('ORGANIZER_EMAILS').toLowerCase().split(',').map((s) => s.trim()).filter((s) => s !== '')
}

/**
 * With no list configured (password login on a dev machine) every organizer account is trusted. A list that is
 * configured but empty, such as a secret file not mounted yet, trusts nobody.
 */
function isAllowedOrganizer(email) {
  if (!organizerEmailsConfigured()) {
    return true
  }
  return organizerEmails().indexOf((email || '').toLowerCase()) !== -1
}

module.exports = { env, readSecret, appUrl, organizerEmailsConfigured, organizerEmails, isAllowedOrganizer }
