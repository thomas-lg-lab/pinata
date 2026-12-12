export type Vars = Record<string, string | number>
export type Msg = string | ((v: Vars) => string)

/**
 * The message `key` of `table`, filled with `vars`; the key itself when the table has no such message.
 * Some keys are built at run time, one from the address (`?show=`): only the table's own entries count, so a key
 * such as `constructor` or `toString` never reaches a function inherited from Object.
 */
export function message(table: Readonly<Record<string, Msg>>, key: string, vars: Vars = {}): string {
  if (!Object.hasOwn(table, key)) return key
  const msg = table[key]
  if (typeof msg === 'function') return msg(vars)
  return msg.replace(/\{(\w+)\}/g, (match, name: string) => (Object.hasOwn(vars, name) ? String(vars[name]) : match))
}
