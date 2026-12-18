import { a } from '../i18n/index.svelte'

/** Every list has the same two arrows: named after their item, a screen reader user can tell them apart. */
export function moveLabel(direction: 'Up' | 'Down', name: string): string {
  const of = name.trim()
  return of ? a(`eras.move${direction}Named`, { name: of }) : a(`eras.move${direction}`)
}
