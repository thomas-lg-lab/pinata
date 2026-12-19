/// <reference path="../pb_data/types.d.ts" />

function limitCreation(e) {
  const { CREATE_RULES, spend } = require(`${__hooks}/lib/limits.js`)
  const { isTrusted } = require(`${__hooks}/lib/access.js`)
  if (!isTrusted(e) && !spend(e, e.get('pinata.device'), CREATE_RULES[e.collection.name])) {
    throw new TooManyRequestsError()
  }
  return e.next()
}
onRecordCreateRequest(limitCreation, 'scores', 'photos')
