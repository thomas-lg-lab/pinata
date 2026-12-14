/// <reference path="../../pb_data/types.d.ts" />

const { langOf, text } = require(`${__hooks}/lib/texts.js`)

function calendarFile(config, lang) {
  lang = lang || langOf(config)
  const tr = ((config.tr || {})[lang]) || {}
  const pick = (key) => (typeof tr[key] === 'string' && tr[key].trim() ? tr[key] : config[key])
  const start = new Date(config.eventDate || '')
  if (isNaN(start.getTime())) {
    return ''
  }
  const end = new Date(start.getTime() + 7 * 3600 * 1000)
  const stamp = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const esc = (v) => String(v || '').replace(/\\/g, '\\\\').replace(/[;,]/g, (c) => '\\' + c).replace(/\r?\n/g, '\\n')
  const where = [pick('venueName'), pick('address'), config.city].map((v) => String(v || '').trim()).filter(Boolean).join(', ')
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//pinata//' + lang.toUpperCase(), 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    'UID:party-' + stamp(start) + '@pinata', 'DTSTAMP:' + stamp(new Date()), 'DTSTART:' + stamp(start), 'DTEND:' + stamp(end),
    'SUMMARY:' + esc(text(config, 'calendar.summary', lang)), 'LOCATION:' + esc(where),
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n') + '\r\n'
}

module.exports = { calendarFile }
