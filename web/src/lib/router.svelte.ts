import { confirmLeave } from './unsaved.svelte'

function parse(): string[] {
  return location.hash.replace(/^#\/?/, '').split('?')[0].split('/').filter(Boolean)
}

export const route = $state({ parts: parse() })
let shown = location.hash

/** A hash change cannot be cancelled, so a refused one is undone by putting the previous hash back without a new event. */
export function followHash(): void {
  window.addEventListener('hashchange', () => {
    const samePage = parse().join('/') === route.parts.join('/')
    if (!samePage && !confirmLeave()) {
      history.replaceState(null, '', shown)
      return
    }
    shown = location.hash
    route.parts = parse()
    if (!samePage) window.scrollTo({ top: 0 })
  })
}

export function go(path: string): void {
  location.hash = '#/' + path.replace(/^\//, '')
}

export function href(path: string): string {
  return '#/' + path.replace(/^\//, '')
}
