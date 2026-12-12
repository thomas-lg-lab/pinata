/// <reference path="../pb_data/types.d.ts" />

// Outside /api/ on purpose: the access-code guard only covers /api/, and the lab's probes carry no code.
routerAdd('GET', '/healthz', (e) => e.string(200, 'ok'))
