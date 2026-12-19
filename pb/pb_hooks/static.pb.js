/// <reference path="../pb_data/types.d.ts" />

// PocketBase serves pb_public itself, uncompressed, unless a hook took the route first: this one adds gzip, and the
// middleware of guard.pb.js the Cache-Control of the files under /assets/. Both handlers are PocketBase's own, so the
// route takes no JS runtime: a file must not hold one while it is sent.
// The `false` repeats the image's --indexFallback=false (the Dockerfile says why), which this route replaces.
routerAdd('GET', '/{path...}', $apis.static(`${__hooks}/../pb_public`, false), $apis.gzip())
