/// <reference path="../../pb_data/types.d.ts" />

const BACKUP_PREFIX = 'pre_migration_'
const BACKUPS_KEPT = 3
/** Set in the app store while a database that had no site collection is migrated: read by 1798500000_access_published.js. */
const NEW_INSTALL = 'pinata.newInstall'

/** PocketBase gives the hooks no access to its list of migrations: the folder is read from the command line instead. */
function migrationsDir(app) {
  const args = $os.args
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--migrationsDir' && i + 1 < args.length) {
      return args[i + 1]
    }
    if (args[i].indexOf('--migrationsDir=') === 0) {
      return args[i].slice('--migrationsDir='.length)
    }
  }
  return $filepath.join(app.dataDir(), '..', 'pb_migrations')
}

/** The app migrations not applied yet; null when the folder cannot be read. */
function pendingMigrations(app) {
  let entries
  try {
    entries = $os.readDir(migrationsDir(app))
  } catch (_) {
    return null
  }
  const rows = arrayOf(new DynamicModel({ file: '' }))
  app.db().newQuery('SELECT file FROM _migrations').all(rows)
  const applied = {}
  for (const row of rows) {
    applied[row.file] = true
  }
  return entries
    .filter((entry) => !entry.isDir() && /\.(js|ts)$/.test(entry.name()))
    .map((entry) => entry.name())
    .filter((name) => !applied[name])
}

/**
 * Backs up the data as it is before migrating, then keeps the last few of these backups. Throws when the backup fails:
 * migrating without it would change the only copy of the party.
 */
function backupBeforeMigrating(app, pending) {
  const log = require(`${__hooks}/lib/log.js`)
  const name = BACKUP_PREFIX + new Date().toISOString().replace(/\D/g, '').slice(0, 14) + '.zip'
  try {
    app.createBackup(new Context(), name)
  } catch (err) {
    throw new Error('Could not back up the data before applying new migrations, so they were not applied: ' + err + '. Free some space in /data/backups or fix its permissions, then start again.')
  }
  log.warn(app, 'Backed up the data before applying new migrations.', { backup: name, migrations: pending ? pending.join(', ') : 'unknown' })
  let fsys = null
  try {
    fsys = app.newBackupsFilesystem()
    const keys = fsys.list(BACKUP_PREFIX).map((item) => item.key).sort().reverse()
    for (const key of keys.slice(BACKUPS_KEPT)) {
      fsys.delete(key)
    }
  } catch (err) {
    log.error(app, 'Could not remove the older pre-migration backups.', { error: err })
  } finally {
    if (fsys) {
      fsys.close()
    }
  }
}

module.exports = { NEW_INSTALL, BACKUP_PREFIX, BACKUPS_KEPT, pendingMigrations, backupBeforeMigrating }
