/// <reference path="../pb_data/types.d.ts" />

// PocketBase serves pb_public itself, uncompressed and with no Cache-Control, unless a hook took the route first:
// this one adds both. Vite names every file under /assets/ after a hash of its content, so a new build is a new
// name and a browser may keep these for good; the other files (favicon, robots.txt) keep asking each time.
// The `false` repeats the image's --indexFallback=false (the Dockerfile says why), which this route replaces.
routerAdd('GET', '/{path...}', $apis.static(`${__hooks}/../pb_public`, false), (e) => {
  if (e.request.pathValue('path').indexOf('assets/') !== 0) {
    return e.next()
  }
  e.response.header().set('Cache-Control', 'public, max-age=31536000, immutable')
  try {
    return e.next()
  } catch (err) {
    // A missing file must not be remembered for a year.
    e.response.header().del('Cache-Control')
    throw err
  }
}, $apis.gzip())
