/// <reference path="../pb_data/types.d.ts" />

onBootstrap((e) => {
  // Images before the lab runtime contract kept the data in /pb/pb_data. An upgrade that kept that mount would
  // otherwise open an empty /data without a word and serve a blank party.
  let legacyMount = false
  try {
    $os.stat('/pb/pb_data/data.db')
    legacyMount = true
  } catch (_) {}
  if (legacyMount) {
    throw new Error('The data volume is mounted at /pb/pb_data, but the image now reads /data: mount it at /data instead (docs/deploy.md, Upgrades).')
  }
  e.next()
  const { pendingMigrations, backupBeforeMigrating } = require(`${__hooks}/lib/migrations.js`)
  const { accessRecord } = require(`${__hooks}/lib/access.js`)
  // Only PocketBase's own migrations have run at this point: the party's are still to come, and are applied to the
  // only copy of the data unless it is backed up here. A folder that cannot be listed counts as something to apply.
  const freshInstall = !e.app.hasTable('site')
  if (!freshInstall) {
    const pending = pendingMigrations(e.app)
    if (pending === null || pending.length > 0) {
      backupBeforeMigrating(e.app, pending)
    }
  }
  // On a fresh database the serve command applies migrations only after bootstrap,
  // so the collections configured below would not exist yet.
  e.app.runAllMigrations()
  // The migrations open the site, as an install that already ran expects. A new one starts with placeholder content
  // and a working reply form, so it stays closed until an organizer opens it; failing to close it stops the start.
  if (freshInstall) {
    const access = accessRecord(e.app)
    if (access && access.collection().fields.getByName('published')) {
      access.set('published', false)
      e.app.save(access)
    }
  }
  const { env, readSecret, appUrl, organizerEmailsConfigured, organizerEmails, isAllowedOrganizer } = require(`${__hooks}/lib/env.js`)
  const { oidcProvider } = require(`${__hooks}/lib/oidc.js`)
  const log = require(`${__hooks}/lib/log.js`)

  const organizers = e.app.findCollectionByNameOrId('organizers')
  const provider = oidcProvider(e.app)
  organizers.oauth2.enabled = !!provider
  organizers.oauth2.providers = provider ? [provider] : []
  organizers.passwordAuth.enabled = env('PARTY_PASSWORD_LOGIN', '') === '1'
  e.app.save(organizers)

  const settings = e.app.settings()
  // PocketBase's defaults store every request for 5 days with the caller's address, and the log travels in each
  // backup. Only failed requests and server problems are kept, without addresses: enough to see what went wrong.
  settings.logs.logIP = false
  settings.logs.minLevel = 4
  // A value PocketBase refuses would stop the start, and a container that restarts on failure then loops with an
  // error that names a setting, not the variable: the feature is turned off instead, and the log says which one.
  // Each step saves on its own, and undoes all it wrote: a refused value left in memory would fail every later save.
  const applyOrTurnOff = (apply, turnOff, problem) => {
    try {
      apply()
      e.app.save(settings)
    } catch (err) {
      log.error(e.app, problem, { error: err })
      try {
        turnOff()
        e.app.save(settings)
      } catch (again) {
        log.error(e.app, 'The settings could not be saved after that.', { error: again })
      }
    }
  }
  const appURL = appUrl()
  const previousAppURL = settings.meta.appURL
  applyOrTurnOff(() => {
    if (appURL) {
      settings.meta.appURL = appURL
    }
  }, () => {
    settings.meta.appURL = previousAppURL
  }, 'APP_URL is not a valid address: the links sent to guests keep the previous one.')
  const ipHeader = env('TRUSTED_IP_HEADER', '').trim()
  applyOrTurnOff(() => {
    settings.trustedProxy.headers = ipHeader ? [ipHeader] : []
  }, () => {
    settings.trustedProxy.headers = []
  }, 'TRUSTED_IP_HEADER was refused: every guest counts as one address for the rate limits.')

  const smtpHost = env('SMTP_HOST', '').trim()
  // parseInt, as before: an env file keeps a trailing comment in the value ("587 # submission").
  const smtpPort = parseInt(env('SMTP_PORT', '587'), 10)
  const sender = env('SMTP_SENDER', '').trim()
  const previousSmtp = { host: settings.smtp.host, port: settings.smtp.port, username: settings.smtp.username, password: settings.smtp.password }
  const previousSender = settings.meta.senderAddress
  const smtpOff = () => {
    Object.assign(settings.smtp, previousSmtp, { enabled: false })
    settings.meta.senderAddress = previousSender
  }
  let smtpProblem = ''
  if (smtpHost && !(smtpPort >= 1 && smtpPort <= 65535)) {
    smtpProblem = 'SMTP_PORT is not a port number: emails are off.'
  } else if (smtpHost && !sender) {
    smtpProblem = 'SMTP_HOST is set without SMTP_SENDER, the address emails are sent from: emails are off.'
  }
  if (smtpProblem) {
    log.error(e.app, smtpProblem)
  }
  applyOrTurnOff(() => {
    if (!smtpHost || smtpProblem) {
      return smtpOff()
    }
    settings.smtp.enabled = true
    settings.smtp.host = smtpHost
    settings.smtp.port = smtpPort
    settings.smtp.username = env('SMTP_USERNAME', '')
    settings.smtp.password = readSecret('SMTP_PASSWORD')
    settings.meta.senderAddress = sender
  }, smtpOff, 'SMTP_HOST or SMTP_SENDER was refused: emails are off.')

  const keep = Number(env('BACKUP_KEEP', '7'))
  const keepValid = Number.isInteger(keep) && keep > 0
  if (!keepValid) {
    log.warn(e.app, 'BACKUP_KEEP is not a whole number above 0: keeping 7 backups.', { BACKUP_KEEP: env('BACKUP_KEEP', '') })
  }
  const backupsOff = () => {
    settings.backups.cron = ''
  }
  applyOrTurnOff(() => {
    settings.backups.cron = env('BACKUP_CRON', '')
    settings.backups.cronMaxKeep = keepValid ? keep : 7
  }, backupsOff, 'BACKUP_CRON is not a valid schedule (five fields, such as "0 3 * * *"): automatic backups are off.')

  if (organizerEmailsConfigured() && organizerEmails().length === 0) {
    log.warn(e.app, 'ORGANIZER_EMAILS is set but holds no address: nobody can log in to the backstage.')
  }
  if (env('APP_URL', '') !== '' && !/^https?:\/\//i.test(env('APP_URL', '').trim())) {
    log.warn(e.app, 'APP_URL has no https:// in front: links sent to guests will not open.', { APP_URL: env('APP_URL', '') })
  }

  if (!appURL) {
    log.warn(e.app, 'APP_URL is not set: guests get no edit link by email, shared links show no image, and the access cookie is not marked Secure.')
  } else if (env('APP_URL', '') === '') {
    log.warn(e.app, 'APP_URL is not set: using the Application URL of the PocketBase settings.', { url: appURL })
  }
  if (appURL && appURL.indexOf('https://') !== 0) {
    log.warn(e.app, 'The site address does not start with https://: the access cookie is not marked Secure.')
  }

  // The access gate stays closed while this row is missing, and organizers set the code on it. A failed check must
  // not stop the start: requests keep the gate closed on their own.
  try {
    if (!accessRecord(e.app)) {
      const access = new Record(e.app.findCollectionByNameOrId('access'))
      access.set('code', '')
      access.set('salt', $security.randomString(40))
      access.set('published', false)
      e.app.save(access)
      log.warn(e.app, 'The access code record was missing and has been recreated, without a code and closed to guests: an organizer opens the site from the backstage.')
    }
  } catch (err) {
    log.error(e.app, 'Could not check the access code record; the gate stays closed to guests.', { error: err })
  }

  // Removing someone from ORGANIZER_EMAILS must end the sessions they already have.
  if (organizerEmailsConfigured()) {
    for (const organizer of e.app.findAllRecords('organizers')) {
      if (!isAllowedOrganizer(organizer.email())) {
        organizer.refreshTokenKey()
        e.app.save(organizer)
      }
    }
  }
})
