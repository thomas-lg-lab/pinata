/// <reference path="../pb_data/types.d.ts" />

// Outside /api/ on purpose: the access-code guard only covers /api/, and the lab's probes carry no code.
routerAdd('GET', '/healthz', (e) => {
  // Every page and API route loads these texts, generated at build time: a hooks folder without them must not look healthy.
  try {
    require(`${__hooks}/lib/texts.js`)
  } catch (err) {
    require(`${__hooks}/lib/log.js`).error(e.app, 'The server texts (pb_hooks/lib/i18n.js) cannot be loaded: the site cannot answer.', { error: err })
    return e.string(503, 'unavailable')
  }
  return e.string(200, 'ok')
})
