// app.logger() writes to the database outside --dev, so what an operator must see is also printed for the container log.
function print(level, message, details) {
  const pairs = Object.keys(details || {}).map((k) => k + '=' + JSON.stringify(String(details[k])))
  console.log([level, message].concat(pairs).join(' '))
}

function logArgs(details) {
  const args = []
  for (const k of Object.keys(details || {})) args.push(k, String(details[k]))
  return args
}

/** `options.privateDetails`: the details may hold personal data, so they stay in the internal log only. */
function warn(app, message, details, options) {
  app.logger().warn(message, ...logArgs(details))
  print('WARNING', message, options && options.privateDetails ? {} : details)
}

function error(app, message, details, options) {
  app.logger().error(message, ...logArgs(details))
  print('ERROR', message, options && options.privateDetails ? {} : details)
}

module.exports = { warn, error }
