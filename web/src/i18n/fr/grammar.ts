import type { Grammar } from '../locales'
import { plural } from '../plural'

/**
 * « de » or « d’ » before a name: elided before a vowel or an h, and before a y sounded as a vowel, that is followed by a
 * consonant (d’Yves); not before a y followed by a vowel, a consonant there (de Yasmine).
 */
export function deFr(name: string): string {
  return /^([aeiouhàâäéèêëîïôöùûüœæ]|y[^aeiouyàâäéèêëîïôöùûüœæ])/i.test(name) ? 'd’' : 'de '
}

const capFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** « les 30 ans », but « le premier anniversaire », since « le 1 an » reads stiffly, and « l’anniversaire » with no age. */
function anniversaire(age: number): string {
  if (age === 1) return 'le premier anniversaire'
  if (!(age > 1)) return 'l’anniversaire'
  return `les ${age} ${plural('fr', age, 'an', 'ans')}`
}

/**
 * A date an organizer typed, after « avant le » or « jusqu’au », either of which may already be in it: « avant le
 * samedi 1er juin », not « avant le le 1er juin » when they typed the article, nor « jusqu’au jusqu’au 2 ».
 */
export function beforeDateFr(preposition: 'avant' | 'jusqu’à', typed: string): string {
  const text = typed.trim()
  if (/^(avant|jusqu[’'])/i.test(text)) return text
  if (/^l[’']/i.test(text)) return `${preposition} ${text}`
  const rest = text.replace(/^le\s+/i, '')
  return preposition === 'avant' ? `avant le ${rest}` : `jusqu’au ${rest}`
}

/** An hour an organizer typed, after « jusqu’à » unless it is already there (« jusqu’au bout de la nuit »). */
export function untilFr(typed: string): string {
  const text = typed.trim()
  return /^jusqu[’']/i.test(text) ? text : `jusqu’à ${text}`
}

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
      de: deFr(p.name),
      age: String(p.age),
      anniversaire: anniversaire(p.age),
      Anniversaire: capFirst(anniversaire(p.age)),
      naissance: p.birth,
      annee: p.year,
      elle: f.elle,
      Elle: capFirst(f.elle),
      lui: f.lui,
      la: f.la,
      e: f.e,
    }
  },
  time: (h, m) => (m ? `${h}\u00a0h\u00a0${String(m).padStart(2, '0')}` : `${h}\u00a0h`),
  help: 'Variables : {prenom} {de}{prenom} (de Paul, d’Alice) {age} {anniversaire} {Anniversaire} (les 30 ans, le premier anniversaire) {naissance} {annee}. Accords : {elle} {Elle} {lui} (elle, lui, iel) {la} (la, le, lae) et {e} (surprise, surpris, surpris·e). Pour un mot qui change davantage, {fière|fier|fier·e} donne la forme elle, il ou iel. Pour un mot qui s’accorde avec un nombre, {age:an|ans} donne le singulier ou le pluriel : ça marche avec {age} et les nombres des jeux ({score}, {moves}, {n}).',
}
