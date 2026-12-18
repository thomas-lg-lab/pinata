/// <reference path="../pb_data/types.d.ts" />

// Outside /api/ on purpose: the access-code guard only covers /api/, and the lab's probes carry no code.
routerAdd('GET', '/healthz', (e) => {
  // The pages and the API all load these: a hooks folder without its generated texts must not look healthy.
  try {
    require(`${__hooks}/lib/texts.js`).siteConfig(e.app)
  } catch (err) {
    return e.string(503, 'the site cannot answer: ' + err)
  }
  return e.string(200, 'ok')
})
