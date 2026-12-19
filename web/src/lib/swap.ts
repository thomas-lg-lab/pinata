export function swap<T>(list: T[], i: number, by: number): boolean {
  const j = i + by
  if (j < 0 || j >= list.length) return false
  ;[list[i], list[j]] = [list[j], list[i]]
  return true
}
