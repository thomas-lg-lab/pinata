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
  const { env, readSecret, organizerEmailsConfigured, isAllowedOrganizer } = require(`${__hooks}/lib/env.js`)
  const { oidcProvider } = require(`${__hooks}/lib/oidc.js`)

  const organizers = e.app.findCollectionByNameOrId('organizers')
  const provider = oidcProvider(e.app)
  organizers.oauth2.enabled = !!provider
  organizers.oauth2.providers = provider ? [provider] : []
  organizers.passwordAuth.enabled = env('PARTY_PASSWORD_LOGIN', '') === '1'
  e.app.save(organizers)

  const settings = e.app.settings()
  settings.meta.appURL = env('APP_URL', settings.meta.appURL)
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
  e.app.save(settings)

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
