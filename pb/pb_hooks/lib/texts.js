/// <reference path="../../pb_data/types.d.ts" />

// Mirrors web/src/i18n/<lang>/grammar.ts and the share, gate and mail texts of
// web/src/i18n/<lang>/template.ts: the server cannot import the app's TypeScript.
const PRONOUN_INDEX = { she: 0, he: 1, they: 2 }

const LANGS = {
  fr: {
    placeholders: { name: '[PRÉNOM]', birth: '[NAISSANCE]', year: '[ANNÉE]' },
    vars: (p) => {
      const f = { she: { elle: 'elle', lui: 'elle', la: 'la', e: 'e' }, he: { elle: 'il', lui: 'lui', la: 'le', e: '' }, they: { elle: 'iel', lui: 'iel', la: 'lae', e: '·e' } }[p.pronoun] || { elle: 'elle', lui: 'elle', la: 'la', e: 'e' }
      return { prenom: p.name, age: p.age, naissance: p.birth, annee: p.year, elle: f.elle, Elle: cap(f.elle), lui: f.lui, la: f.la, e: f.e }
    },
    texts: {
      'share.title': '{prenom} a {age} ans',
      'share.ogTitle': '{prenom} a {age} ans. Oui, {lui} aussi est surpris{e}.',
      'share.description': 'Toutes les infos de la fête, et un bouton pour dire si tu viens.',
      'gate.title': 'Une fête se prépare',
      'gate.text': 'Entre le code reçu avec ton invitation. Pas de code, pas de gâteau.',
      'mail.sender': 'Les {age} ans de {prenom}',
      'calendar.summary': 'Les {age} ans de {prenom}',
      'mail.subject': 'Ta réponse pour les {age} ans de {prenom}',
    },
    messages: {
      notOrganizer: 'Ce compte n’est pas organisateur.',
      accessRequired: 'Code d’accès requis.',
      wrongCode: 'Ce n’est pas le bon code.',
      unknownLink: 'Lien inconnu.',
      maybeClosed: 'La réponse « peut-être » n’est plus proposée : choisis oui ou non.',
      photosClosed: 'L’envoi de photos est fermé.',
      mail: (name, link) => '<p>Merci ' + name + ' !</p>' +
        '<p>Pour modifier ta réponse plus tard, garde ce lien : <a href="' + link + '">' + link + '</a></p>' +
        '<p>Il ne marche que pour toi, ne le partage pas.</p>',
    },
  },
  en: {
    placeholders: { name: '[NAME]', birth: '[BIRTH YEAR]', year: '[YEAR]' },
    vars: (p) => {
      const f = { she: { they: 'she', them: 'her', their: 'her', is: 'is', has: 'has' }, he: { they: 'he', them: 'him', their: 'his', is: 'is', has: 'has' }, they: { they: 'they', them: 'them', their: 'their', is: 'are', has: 'have' } }[p.pronoun] || { they: 'she', them: 'her', their: 'her', is: 'is', has: 'has' }
      return { name: p.name, age: p.age, ageth: ordinal(Number(p.age)), born: p.birth, year: p.year, they: f.they, They: cap(f.they), them: f.them, their: f.their, Their: cap(f.their), is: f.is, has: f.has }
    },
    texts: {
      'share.title': '{name} is turning {age}',
      'share.ogTitle': '{name} is turning {age}. Yes, {they} {is} surprised too.',
      'share.description': 'All the party info, and a button to say if you’re coming.',
      'gate.title': 'A party is brewing',
      'gate.text': 'Enter the code from your invitation. No code, no cake.',
      'mail.sender': '{name}’s {ageth} birthday',
      'calendar.summary': '{name}’s {ageth} birthday',
      'mail.subject': 'Your reply for {name}’s {ageth} birthday',
    },
    messages: {
      notOrganizer: 'This account is not an organizer.',
      accessRequired: 'Access code required.',
      wrongCode: 'That’s not the right code.',
      unknownLink: 'Unknown link.',
      maybeClosed: '“Maybe” is no longer offered: please choose yes or no.',
      photosClosed: 'Sending photos is closed.',
      mail: (name, link) => '<p>Thanks ' + name + '!</p>' +
        '<p>To change your reply later, keep this link: <a href="' + link + '">' + link + '</a></p>' +
        '<p>It only works for you, so don’t share it.</p>',
    },
  },
}

function ordinal(n) {
  const mod100 = n % 100
  const mod10 = n % 10
  if (mod100 >= 11 && mod100 <= 13) {
    return n + 'th'
  }
  return n + (mod10 === 1 ? 'st' : mod10 === 2 ? 'nd' : mod10 === 3 ? 'rd' : 'th')
}

function cap(value) {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

function siteConfig(app) {
  try {
    const record = app.findFirstRecordByFilter('site', '')
    return { record: record, config: JSON.parse(record.getString('config') || '{}') }
  } catch (_) {
    return { record: null, config: {} }
  }
}

function langOf(config) {
  return Object.prototype.hasOwnProperty.call(LANGS, config.lang) ? config.lang : 'fr'
}

function message(app, key) {
  return LANGS[langOf(siteConfig(app).config)].messages[key]
}

function fill(template, config) {
  const lang = LANGS[langOf(config)]
  const person = config.person || {}
  const ph = lang.placeholders
  const vars = lang.vars({
    name: person.name || ph.name,
    age: String(person.age || ''),
    birth: person.birthYear ? String(person.birthYear) : ph.birth,
    year: person.birthYear ? String(person.birthYear + person.age) : ph.year,
    pronoun: person.pronoun,
  })
  const index = PRONOUN_INDEX[person.pronoun] || 0
  return String(template).replace(/\{([^{}]*)\}/g, (match, inner) => {
    if (inner.indexOf('|') !== -1) {
      return inner.split('|')[index] || ''
    }
    return Object.prototype.hasOwnProperty.call(vars, inner) ? String(vars[inner]) : match
  })
}

function customText(config, key) {
  const texts = config.texts || {}
  const lang = langOf(config)
  return (texts[lang] || {})[key] || ''
}

function text(config, key) {
  const custom = customText(config, key)
  return fill(custom && String(custom).trim() ? custom : LANGS[langOf(config)].texts[key], config)
}

module.exports = { LANGS, siteConfig, langOf, message, text }
