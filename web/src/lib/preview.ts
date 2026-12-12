import { site } from './site.svelte'
import { route } from './router.svelte'
import { highlight } from './spotlight'
import type { TextKey } from './person.svelte'
import type { SiteConfig } from './types'

export const inPreview = window.self !== window.top

let started = false

export function initPreview(): void {
  if (!inPreview || started) return
  started = true
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || e.source !== window.parent) return
    const data = e.data as { type?: string; texts?: SiteConfig['texts']; layout?: SiteConfig['layout']; key?: TextKey; path?: string }
    if (data.type === 'preview:texts' && site.record && data.texts) {
      site.record.config.texts = data.texts
      if (data.layout) site.record.config.layout = data.layout
    }
    if (data.type === 'preview:go' && data.path !== undefined && route.parts.join('/') !== data.path) {
      location.hash = `#/${data.path}`
    }
    if (data.type === 'preview:show' && data.key && data.path !== undefined) {
      if (route.parts.join('/') === data.path) {
        highlight(data.key)
      } else {
        location.hash = `#/${data.path}?show=${encodeURIComponent(data.key)}`
      }
    }
  })
  window.parent.postMessage({ type: 'preview:ready' }, location.origin)
}
