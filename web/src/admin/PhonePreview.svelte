<script lang="ts">
  import { tick, type Snippet } from 'svelte'
  import { a, type Locale } from '../i18n/index.svelte'
  import type { SiteConfig } from '../lib/types'
  import type { TextKey } from '../lib/person.svelte'

  /**
   * The guest site in a phone-sized frame, showing the unsaved `config` keys before they are saved.
   * `go` and `show` are replaced, not mutated, each time the preview should act, even on the same page or text again.
   * `cover` is drawn over the site for what no page of it shows (a mail, a link preview).
   */
  let { config, lang, go, show, note = a('guestView.previewNote'), cover }: {
    config: Partial<SiteConfig>
    lang?: Locale
    go?: { path: string }
    show?: { key: TextKey; path: string } | null
    note?: string
    cover?: Snippet
  } = $props()

  let frame = $state<HTMLIFrameElement>()
  let ready = $state(false)
  let open = $state(false)
  let panel = $state<HTMLElement>()
  let toggle = $state<HTMLButtonElement>()
  let closer = $state<HTMLButtonElement>()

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

  // The config goes first: a page or a text asked for at the same time is looked up in what it holds.
  $effect(() => {
    const message = { type: 'preview:config', config: $state.snapshot(config), lang }
    if (ready) post(message)
  })

  $effect(() => {
    const path = go?.path
    if (ready && path !== undefined) post({ type: 'preview:go', path })
  })

  $effect(() => {
    const target = show
    if (ready && target) post({ type: 'preview:show', key: target.key, path: target.path })
  })

  // Wide enough, the preview sits beside the page and has no close button: left open, it would keep the page inert.
  $effect(() => {
    const narrow = window.matchMedia('(max-width: 1180px)')
    const onChange = () => { if (!narrow.matches) open = false }
    narrow.addEventListener('change', onChange)
    return () => narrow.removeEventListener('change', onChange)
  })

  // On a small screen the preview covers the page. Everything outside it is made inert, so the keyboard and a screen
  // reader stay in the preview; the walk up is needed because the preview sits deep inside the page it covers.
  $effect(() => {
    if (!open || !panel) return
    const silenced: HTMLElement[] = []
    for (let node: HTMLElement = panel; node.parentElement; node = node.parentElement) {
      for (const sibling of node.parentElement.children) {
        if (sibling !== node && sibling instanceof HTMLElement && !sibling.inert) {
          sibling.inert = true
          silenced.push(sibling)
        }
      }
    }
    void tick().then(() => closer?.focus())
    return () => {
      for (const element of silenced) element.inert = false
      toggle?.focus()
    }
  })
</script>

<svelte:window onkeydown={(e) => { if (open && e.key === 'Escape') open = false }} />

<button bind:this={toggle} type="button" class="btn sun toggle" aria-expanded={open} onclick={() => (open = true)}>{a('texts.previewOpen')}</button>

<aside bind:this={panel} class="preview" class:open role={open ? 'dialog' : undefined} aria-modal={open ? 'true' : undefined} aria-label={a('texts.preview')}>
  <div class="preview-head">
    <p><strong>{a('texts.previewTitle')}</strong><span>{note}</span></p>
    <button bind:this={closer} type="button" class="btn small close" onclick={() => (open = false)}>{a('texts.previewClose')}</button>
  </div>
  <div class="phone">
    <iframe bind:this={frame} class:hidden={!!cover} src="{location.pathname}#/" title={a('texts.preview')}></iframe>
    {#if cover}<div class="cover">{@render cover()}</div>{/if}
  </div>
</aside>

<style>
  .preview { position: sticky; top: 64px; display: flex; flex-direction: column; gap: 8px; }
  .preview-head { display: flex; align-items: center; gap: 10px; }
  .preview-head p { display: flex; flex-direction: column; font-size: 13px; margin: 0; flex: 1; }
  .preview-head span { color: var(--ink-soft); }
  .toggle, .close { display: none; }
  .phone { position: relative; width: 392px; height: min(760px, calc(100vh - 140px)); border: 3px solid var(--ink); border-radius: 28px; overflow: hidden; background: var(--ground); box-shadow: 6px 6px 0 var(--ink); }
  iframe { width: 100%; height: 100%; border: 0; display: block; }
  iframe.hidden { visibility: hidden; }
  .cover { position: absolute; inset: 0; padding: 20px 16px; display: flex; flex-direction: column; gap: 10px; overflow: auto; background: var(--ground); }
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
