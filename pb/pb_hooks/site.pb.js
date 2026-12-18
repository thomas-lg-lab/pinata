/// <reference path="../pb_data/types.d.ts" />

function rejectBadConfig(e) {
  const { configProblem } = require(`${__hooks}/lib/config.js`)
  const { message } = require(`${__hooks}/lib/texts.js`)
  const raw = e.record.getString('config')
  const problem = configProblem(raw === '' ? {} : JSON.parse(raw))
  if (problem) {
    const text = message(e.app, 'invalidConfig', e)
    throw new BadRequestError(text, { config: new ValidationError('invalid_config_' + problem.replace('.', '_'), text) })
  }
  e.next()
}

/**
 * The backstage sends the version it merged its change into: if another save landed since, this one would erase it.
 * A request without the header (the PocketBase admin, a script) is not checked. Two saves sent within the same few
 * milliseconds can both pass before either is written: the window is accepted, PocketBase gives a hook no row lock.
 */
function rejectStaleSave(e) {
  // requestInfo() lowercases header names and turns dashes into underscores.
  const expected = e.requestInfo().headers['x_site_version']
  if (expected && expected !== e.record.original().getString('updated')) {
    const { message } = require(`${__hooks}/lib/texts.js`)
    const text = message(e.app, 'siteChanged', e)
    throw new ApiError(409, text, { config: new ValidationError('site_changed', text) })
  }
  e.next()
}

/**
 * A backstage tab opened before options had ids saves the ids it loaded next to the options it edited: with as many
 * options as before, they pass every check and file the answers under the wrong option. The backstage that keeps ids
 * and options together says so; the PocketBase admin and scripts, which send no version, are not checked.
 */
function rejectOutdatedBackstage(e) {
  const headers = e.requestInfo().headers
  if (headers['x_site_version'] && !headers['x_form_option_ids']) {
    const { optionsChanged } = require(`${__hooks}/lib/config.js`)
    const parse = (record) => JSON.parse(record.getString('config') || '{}')
    if (optionsChanged(parse(e.record.original()), parse(e.record))) {
      const { message } = require(`${__hooks}/lib/texts.js`)
      const text = message(e.app, 'backstageOutdated', e)
      throw new ApiError(409, text, { config: new ValidationError('backstage_outdated', text) })
    }
  }
  e.next()
}

onRecordCreateRequest(rejectBadConfig, 'site')
onRecordUpdateRequest(rejectBadConfig, 'site')
onRecordUpdateRequest(rejectStaleSave, 'site')
onRecordUpdateRequest(rejectOutdatedBackstage, 'site')
