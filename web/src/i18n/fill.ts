import type { Locale } from './locales'
import { plural } from './plural'

/**
 * `{age:an|ans}` split into the variable, its singular and its plural; null when the placeholder is not one. Read by
 * hand rather than with one expression: a regular expression with two optional parts backtracks quadratically on a
 * long text between braces, and an organizer can type one.
 */
function counted(inner: string): [name: string, one: string, other: string] | null {
  const colon = inner.indexOf(':')
  if (colon < 1 || !/^\w+$/.test(inner.slice(0, colon))) return null
  const forms = inner.slice(colon + 1).split('|')
  if (forms.length > 2) return null
  return [inner.slice(0, colon), forms[0], forms[1] || forms[0]]
}

/**
 * A template with its variables filled. `{name}` is a variable; `{elle|il|iel}` picks the form of the pronoun at
 * `pronoun`; `{age:an|ans}` picks the singular or the plural that agrees with the number in the variable `age`.
 * A placeholder it cannot fill is left as typed, so a mistake shows instead of vanishing. A colon before a name that is
 * not a variable is read as it was before counts existed, so texts organizers stored then ({Reine:|Roi:}) still read the same.
 */
export function fillTemplate(template: string, vars: Record<string, string>, pronoun: number, lang: Locale): string {
  const has = (name: string) => Object.prototype.hasOwnProperty.call(vars, name)
  return template.replace(/\{([^{}]*)\}/g, (match, inner: string) => {
    const count = counted(inner)
    if (count && has(count[0])) return plural(lang, vars[count[0]], count[1], count[2])
    if (inner.indexOf('|') !== -1) return inner.split('|')[pronoun] || ''
    return has(inner) ? vars[inner] : match
  })
}
