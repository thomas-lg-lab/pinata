/// <reference path="../pb_data/types.d.ts" />

// A choice answer was stored as the text of its option: correcting a typo in an option orphaned every answer given
// before, and the next edit by one of those guests dropped it. Options get an id (`optionIds`, in line with
// `options`) and the stored answers move from the text to that id.

function choiceQuestions(config) {
  const form = config && config.rsvp && Array.isArray(config.rsvp.form) ? config.rsvp.form : []
  return form.filter((item) => item && item.kind === 'question' && item.type === 'choice' && item.id && Array.isArray(item.options))
}

function eachAnswer(app, questions, convert) {
  for (const record of app.findAllRecords('rsvps')) {
    const answers = JSON.parse(record.getString('answers') || '{}') || {}
    let changed = false
    for (const q of questions) {
      const value = answers[q.id]
      const converted = typeof value === 'string' ? convert(q, value) : value
      if (converted !== value) {
        answers[q.id] = converted
        changed = true
      }
    }
    if (changed) {
      // Not app.save: it would stamp every reply as updated today, and organizers read that date as the guest's last change.
      app.db().newQuery('UPDATE rsvps SET answers = {:answers} WHERE id = {:id}').bind({ answers: JSON.stringify(answers), id: record.id }).execute()
    }
  }
}

migrate((app) => {
  for (const site of app.findAllRecords('site')) {
    const config = JSON.parse(site.getString('config') || '{}')
    const questions = choiceQuestions(config).filter((q) => !Array.isArray(q.optionIds) || q.optionIds.length !== q.options.length)
    if (!questions.length) continue
    for (const q of questions) {
      q.optionIds = q.options.map(() => 'o' + $security.randomString(8).toLowerCase())
    }
    site.set('config', config)
    app.save(site)
    // An answer may hold the option in a translation: the text of the language that was the main one when it was given.
    eachAnswer(app, questions, (q, value) => {
      const tr = q.tr || {}
      for (const texts of [q.options].concat(Object.keys(tr).map((lang) => (tr[lang] || {}).options || []))) {
        const i = texts.indexOf(value)
        if (i !== -1 && i < q.optionIds.length) return q.optionIds[i]
      }
      return value
    })
  }
}, (app) => {
  for (const site of app.findAllRecords('site')) {
    const config = JSON.parse(site.getString('config') || '{}')
    const questions = choiceQuestions(config).filter((q) => Array.isArray(q.optionIds) && q.optionIds.length === q.options.length)
    if (!questions.length) continue
    eachAnswer(app, questions, (q, value) => {
      const i = q.optionIds.indexOf(value)
      return i === -1 ? value : q.options[i]
    })
    for (const q of questions) delete q.optionIds
    site.set('config', config)
    app.save(site)
  }
})
