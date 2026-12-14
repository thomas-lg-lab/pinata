import type { Grammar } from '../locales'

const FORMS = {
  elle: { elle: 'elle', lui: 'elle', la: 'la', e: 'e' },
  il: { elle: 'il', lui: 'lui', la: 'le', e: '' },
  iel: { elle: 'iel', lui: 'iel', la: 'lae', e: '·e' },
}

export const grammar: Grammar = {
  placeholders: { name: '[PRÉNOM]', birth: '[NAISSANCE]', year: '[ANNÉE]', years: '[ANNÉES]' },
  pronouns: { elle: 'Elle', il: 'Il', iel: 'Iel (écriture inclusive)' },
  vars: (p) => {
    const f = FORMS[p.pronoun] ?? FORMS.elle
    return {
      prenom: p.name,
      age: String(p.age),
      naissance: p.birth,
      annee: p.year,
      elle: f.elle,
      Elle: f.elle.charAt(0).toUpperCase() + f.elle.slice(1),
      lui: f.lui,
      la: f.la,
      e: f.e,
    }
  },
  time: (h, m) => (m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`),
  help: 'Variables : {prenom} {age} {naissance} {annee}. Accords : {elle} {Elle} {lui} (elle, lui, iel) {la} (la, le, lae) et {e} (surprise, surpris, surpris·e). Pour un mot qui change davantage, {fière|fier|fier·e} donne la forme elle, il ou iel.',
}
