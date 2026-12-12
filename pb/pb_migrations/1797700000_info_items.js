/// <reference path="../pb_data/types.d.ts" />

const MOVED = ['transport', 'parking', 'bring', 'gift', 'lodging']
const TITLES = {
  fr: { transport: 'Transports', parking: 'Parking', bring: 'À apporter', gift: 'Cadeau', lodging: 'Dormir sur place' },
  en: { transport: 'Getting there', parking: 'Parking', bring: 'What to bring', gift: 'Presents', lodging: 'Staying over' },
}

migrate((app) => {
  for (const record of app.findAllRecords('site')) {
    const config = JSON.parse(record.getString('config') || '{}')
    const titles = TITLES[config.lang] || TITLES.fr
    const items = Array.isArray(config.infoItems) ? config.infoItems : []
    for (const key of MOVED) {
      const text = String(config[key] || '').trim()
      if (text) items.push({ title: titles[key], text: text })
      delete config[key]
    }
    config.infoItems = items
    record.set('config', config)
    app.save(record)
  }
}, (app) => {
  for (const record of app.findAllRecords('site')) {
    const config = JSON.parse(record.getString('config') || '{}')
    const titles = TITLES[config.lang] || TITLES.fr
    const kept = []
    for (const item of config.infoItems || []) {
      const key = MOVED.find((k) => titles[k] === item.title)
      if (key && !config[key]) config[key] = item.text
      else kept.push(item)
    }
    config.infoItems = kept
    record.set('config', config)
    app.save(record)
  }
})
