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

onRecordCreateRequest(rejectBadConfig, 'site')
onRecordUpdateRequest(rejectBadConfig, 'site')
