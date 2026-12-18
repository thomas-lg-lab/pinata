import type { Locale } from './locales'
import { plural } from './plural'

/**
 * A template with its variables filled. `{name}` is a variable; `{elle|il|iel}` picks the form of the pronoun at
 * `pronoun`; `{age:an|ans}` picks the singular or the plural that agrees with the number in the variable `age`.
 * A placeholder it cannot fill is left as typed, so a mistake shows instead of vanishing. A colon before a name that is
 * not a variable is read as it was before counts existed, so texts organizers stored then ({Reine:|Roi:}) still read the same.
 */
export function fillTemplate(template: string, vars: Record<string, string>, pronoun: number, lang: Locale): string {
  const has = (name: string) => Object.prototype.hasOwnProperty.call(vars, name)
  return template.replace(/\{([^{}]*)\}/g, (match, inner: string) => {
    const counted = /^(\w+):([^|]*)\|?([^|]*)$/.exec(inner)
    if (counted && has(counted[1])) return plural(lang, vars[counted[1]], counted[2], counted[3] || counted[2])
    if (inner.indexOf('|') !== -1) return inner.split('|')[pronoun] || ''
    return has(inner) ? vars[inner] : match
  })
}
