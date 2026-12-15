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
  // On a fresh database the serve command applies migrations only after bootstrap,
  // so the collections configured below would not exist yet.
  e.app.runAllMigrations()
  const { env, readSecret, appUrl, organizerEmailsConfigured, isAllowedOrganizer } = require(`${__hooks}/lib/env.js`)
  const { oidcProvider } = require(`${__hooks}/lib/oidc.js`)
  const { accessRecord } = require(`${__hooks}/lib/access.js`)
  const log = require(`${__hooks}/lib/log.js`)

  const organizers = e.app.findCollectionByNameOrId('organizers')
  const provider = oidcProvider(e.app)
  organizers.oauth2.enabled = !!provider
  organizers.oauth2.providers = provider ? [provider] : []
  organizers.passwordAuth.enabled = env('PARTY_PASSWORD_LOGIN', '') === '1'
  e.app.save(organizers)

  const settings = e.app.settings()
  const appURL = appUrl()
  if (appURL) {
    settings.meta.appURL = appURL
  }
  const ipHeader = env('TRUSTED_IP_HEADER', '')
  settings.trustedProxy.headers = ipHeader ? [ipHeader] : []
  const smtpHost = env('SMTP_HOST', '')
  if (smtpHost) {
    settings.smtp.enabled = true
    settings.smtp.host = smtpHost
    settings.smtp.port = parseInt(env('SMTP_PORT', '587'), 10)
    settings.smtp.username = env('SMTP_USERNAME', '')
    settings.smtp.password = readSecret('SMTP_PASSWORD')
    settings.meta.senderAddress = env('SMTP_SENDER', '')
  } else {
    settings.smtp.enabled = false
  }
  settings.backups.cron = env('BACKUP_CRON', '')
  settings.backups.cronMaxKeep = parseInt(env('BACKUP_KEEP', '7'), 10) || 7
  // Left alone without the variable, so a bucket typed in the PocketBase admin keeps working.
  const bucket = env('BACKUP_S3_BUCKET', '')
  let s3Missing = []
  if (bucket === 'off') {
    settings.backups.s3.enabled = false
  } else if (bucket) {
    const s3 = {
      BACKUP_S3_REGION: env('BACKUP_S3_REGION', ''),
      BACKUP_S3_ENDPOINT: env('BACKUP_S3_ENDPOINT', ''),
      BACKUP_S3_ACCESS_KEY: env('BACKUP_S3_ACCESS_KEY', ''),
      BACKUP_S3_SECRET: readSecret('BACKUP_S3_SECRET'),
    }
    s3Missing = Object.keys(s3).filter((name) => s3[name] === '')
    // PocketBase refuses to save settings with an incomplete bucket, which would stop the whole site from starting:
    // the backups stay local instead, and the log says why.
    if (s3Missing.length === 0) {
      settings.backups.s3.enabled = true
      settings.backups.s3.bucket = bucket
      settings.backups.s3.region = s3.BACKUP_S3_REGION
      settings.backups.s3.endpoint = s3.BACKUP_S3_ENDPOINT
      settings.backups.s3.accessKey = s3.BACKUP_S3_ACCESS_KEY
      settings.backups.s3.secret = s3.BACKUP_S3_SECRET
      settings.backups.s3.forcePathStyle = env('BACKUP_S3_FORCE_PATH_STYLE', '') === '1'
    }
  }
  e.app.save(settings)

  if (s3Missing.length) {
    log.warn(e.app, 'BACKUP_S3_BUCKET is set but the bucket is incomplete: backups stay in /data/backups, not off-site.', { missing: s3Missing.join(', ') })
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
      e.app.save(access)
      log.warn(e.app, 'The access code record was missing and has been recreated, without a code.')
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
