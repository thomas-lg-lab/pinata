<script lang="ts">
  import { a } from '../i18n/index.svelte'
  import type { SiteConfig } from '../lib/types'

  /** The guest site in a phone-sized frame, showing unsaved blocks and pages before they are saved. */
  /** `go` is replaced, not mutated, each time the preview should open a page, even the same one again. */
  let { layout, pages, go = { path: '' } }: { layout: SiteConfig['layout']; pages: SiteConfig['pages']; go?: { path: string } } = $props()

  let frame = $state<HTMLIFrameElement>()
  let ready = $state(false)
  let open = $state(false)

  function post(message: unknown) {
    frame?.contentWindow?.postMessage(message, location.origin)
  }

  $effect(() => {
    function onMessage(e: MessageEvent) {
      if (e.origin !== location.origin || e.source !== frame?.contentWindow) return
      if ((e.data as { type?: string })?.type === 'preview:ready') ready = true
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  })

  $effect(() => {
    const message = { type: 'preview:texts', layout: $state.snapshot(layout), pages: $state.snapshot(pages) }
    if (ready) post(message)
  })

  $effect(() => {
    const path = go.path
    if (ready) post({ type: 'preview:go', path })
  })
</script>

<button type="button" class="btn sun toggle" aria-expanded={open} onclick={() => (open = true)}>{a('texts.previewOpen')}</button>

<aside class="preview" class:open aria-label={a('texts.preview')}>
  <div class="preview-head">
    <p><strong>{a('texts.previewTitle')}</strong><span>{a('guestView.previewNote')}</span></p>
    <button type="button" class="btn small close" onclick={() => (open = false)}>{a('texts.previewClose')}</button>
  </div>
  <div class="phone"><iframe bind:this={frame} src="{location.pathname}#/" title={a('texts.preview')}></iframe></div>
</aside>

<style>
  .preview { position: sticky; top: 64px; display: flex; flex-direction: column; gap: 8px; }
  .preview-head { display: flex; align-items: center; gap: 10px; }
  .preview-head p { display: flex; flex-direction: column; font-size: 13px; margin: 0; flex: 1; }
  .preview-head span { color: var(--ink-soft); }
  .toggle, .close { display: none; }
  .phone { width: 392px; height: min(760px, calc(100vh - 140px)); border: 3px solid var(--ink); border-radius: 28px; overflow: hidden; background: var(--ground); box-shadow: 6px 6px 0 var(--ink); }
  iframe { width: 100%; height: 100%; border: 0; display: block; }
  @media (max-width: 1180px) {
    .preview { display: none; }
    .preview.open { display: flex; position: fixed; inset: 0; z-index: 40; padding: 16px; align-items: center; justify-content: center; background: color-mix(in srgb, var(--ink) 55%, transparent); }
    .preview.open .preview-head { width: min(392px, 100%); background: var(--white); border: 2px solid var(--ink); border-radius: 14px; padding: 8px 8px 8px 12px; }
    .preview.open .phone { width: min(392px, 100%); height: min(760px, calc(100dvh - 120px)); }
    .toggle { display: inline-flex; position: fixed; right: 20px; bottom: 20px; z-index: 20; box-shadow: 4px 4px 0 var(--ink); }
    .close { display: inline-flex; }
  }
  @media (max-width: 760px) {
    .toggle { bottom: 96px; right: 16px; }
  }
</style>
