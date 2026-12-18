/// <reference path="../pb_data/types.d.ts" />

// The site's pages are #/ routes and the server answers 404 for a missing file. A page typed without its hash
// (party.example/backstage) is sent to the route it names rather than to a bare 404; a path with an extension is
// a file and keeps its 404.
routerUse((e) => {
  const path = e.request.url.path
  if (e.request.method !== 'GET' || path === '/' || path === '/healthz' || path.indexOf('/api/') === 0 || path.indexOf('/_/') === 0) {
    return e.next()
  }
  const last = path.split('/').pop()
  if (last.indexOf('.') !== -1) {
    return e.next()
  }
  return e.redirect(302, '/#' + path.replace(/\/+$/, ''))
})

// Link previews (WhatsApp, Messenger…) never run the app's JavaScript,
// so the page title and share tags are written into the HTML on the server.
routerAdd('GET', '/{$}', (e) => {
  const { accessRecord, codeRequired, isPublished } = require(`${__hooks}/lib/access.js`)
  const { LANGS, siteConfig, langOf, text } = require(`${__hooks}/lib/texts.js`)
  const { escapeHtml } = require(`${__hooks}/lib/html.js`)
  const { appUrl } = require(`${__hooks}/lib/env.js`)
  const site = siteConfig(e.app)
  const config = site.config
  const theme = config.theme || {}
  let html = toString($os.readFile(`${__hooks}/../pb_public/index.html`))
  const meta = {
    title: escapeHtml(text(config, 'share.title')),
    ogTitle: escapeHtml(text(config, 'share.ogTitle')),
    description: escapeHtml(text(config, 'share.description')),
    themeColor: /^#[0-9a-fA-F]{6}$/.test(theme.ink || '') ? theme.ink : '#1B1033',
  }
  const record = accessRecord(e.app)
  const closed = !isPublished(record)
  const gated = closed || codeRequired(record)
  if (closed) {
    meta.title = escapeHtml(LANGS[langOf(config)].messages.siteClosedTitle)
    meta.ogTitle = meta.title
    meta.description = escapeHtml(LANGS[langOf(config)].messages.siteClosed)
  } else if (gated) {
    meta.title = escapeHtml(text(config, 'gate.title'))
    meta.ogTitle = meta.title
    meta.description = escapeHtml(text(config, 'gate.text'))
  }
  html = html
    .replace(/<title>[^<]*<\/title>/, () => '<title>' + meta.title + '</title>')
    .replace(/(<meta property="og:title" content=")[^"]*(")/, (_, a, b) => a + meta.ogTitle + b)
    .replace(/(<meta property="og:description" content=")[^"]*(")/, (_, a, b) => a + meta.description + b)
    .replace(/(<meta name="theme-color" content=")[^"]*(")/, (_, a, b) => a + meta.themeColor + b)
    .replace(/<html lang="[^"]*">/, () => '<html lang="' + langOf(config) + '">')
  const appURL = appUrl()
  if (!gated && site.record && site.record.getString('hero') && appURL) {
    const image = appURL + '/api/files/' + site.record.collection().id + '/' + site.record.id + '/' + site.record.getString('hero') + '?thumb=800x0'
    html = html.replace('</head>', '  <meta property="og:image" content="' + escapeHtml(image) + '">\n</head>')
  }
  e.response.header().set('Cache-Control', 'no-cache')
  return e.html(200, html)
}, $apis.gzip())

// Served over HTTP with its real content type: iOS offers "Add to Calendar" for this, not for a data: link.
routerAdd('GET', '/api/party/calendar.ics', (e) => {
  const { normalizeCode, accessRecord } = require(`${__hooks}/lib/access.js`)
  const { siteConfig, langOf, pickLang, text } = require(`${__hooks}/lib/texts.js`)
  const { escapeHtml } = require(`${__hooks}/lib/html.js`)
  const { calendarFile } = require(`${__hooks}/lib/calendar.js`)
  const config = siteConfig(e.app).config
  const ics = calendarFile(config, pickLang(config, e.request.url.query().get('lang')))
  if (!ics) {
    throw new NotFoundError()
  }
  e.response.header().set('Content-Disposition', 'inline; filename="party.ics"')
  return e.blob(200, 'text/calendar; charset=utf-8', ics)
})
