import type { Grammar } from '../locales'

const FORMS = {
  she: { elle: 'elle', lui: 'elle', la: 'la', e: 'e' },
  he: { elle: 'il', lui: 'lui', la: 'le', e: '' },
  they: { elle: 'iel', lui: 'iel', la: 'lae', e: '·e' },
}

export const grammar: Grammar = {
  placeholders: { name: '[PRÉNOM]', birth: '[NAISSANCE]', year: '[ANNÉE]', years: '[ANNÉES]' },
  pronouns: { she: 'Elle', he: 'Il', they: 'Iel (écriture inclusive)' },
  vars: (p) => {
    const f = FORMS[p.pronoun] ?? FORMS.she
    return {
      prenom: p.name,
      de: /^[aeiouyhàâäéèêëîïôöùûüœæ]/i.test(p.name) ? 'd’' : 'de ',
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
  help: 'Variables : {prenom} {de}{prenom} (de Paul, d’Alice) {age} {naissance} {annee}. Accords : {elle} {Elle} {lui} (elle, lui, iel) {la} (la, le, lae) et {e} (surprise, surpris, surpris·e). Pour un mot qui change davantage, {fière|fier|fier·e} donne la forme elle, il ou iel.',
}
