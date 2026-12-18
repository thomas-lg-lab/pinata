import { site } from './site.svelte'
import { route } from './router.svelte'
import { highlight } from './spotlight'
import type { TextKey } from './person.svelte'
import type { SiteConfig } from './types'
import { mergePreviewConfig } from './previewConfig'
import { isLocale, setPreviewLang } from '../i18n/index.svelte'

export const inPreview = window.self !== window.top

let started = false

export function initPreview(): void {
  if (!inPreview || started) return
  started = true
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || e.source !== window.parent) return
    const data = e.data as { type?: string; config?: Partial<SiteConfig>; key?: TextKey; path?: string; lang?: string }
    // Unsaved changes from the backstage, shown in this preview only.
    if (data.type === 'preview:config' && data.config && site.record) {
      mergePreviewConfig(site.record.config, data.config)
      if (isLocale(data.lang)) setPreviewLang(data.lang)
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
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') window.parent.postMessage({ type: 'preview:escape' }, location.origin)
  })
  window.parent.postMessage({ type: 'preview:ready' }, location.origin)
}
