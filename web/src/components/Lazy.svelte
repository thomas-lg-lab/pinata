<script lang="ts" generics="T">
  import { tick, type Snippet } from 'svelte'
  import { loadOnce } from '../lib/lazy'
  import { focusLost, pageChanged } from '../lib/focus'
  import { g } from '../i18n/index.svelte'

  let { load, children }: { load: () => Promise<{ default: T }>; children: Snippet<[T]> } = $props()

  let loaded = $state<{ default: T } | null>(null)
  let failed = $state(false)
  let retrying = $state(false)

  let retryButton = $state<HTMLButtonElement>()

  async function fetchPart() {
    const wasRetry = retrying
    try {
      loaded = await loadOnce(load)
      failed = false
    } catch {
      failed = true
    }
    retrying = false
    // After a retry the pressed button is gone or was disabled, and what the page mounts may have taken focus. On a
    // page just opened, App moves focus to its heading but stops waiting after a few seconds and never sees the error:
    // this does it when nothing else holds focus. A page opened by its link keeps the browser's start position.
    const move = wasRetry || (pageChanged() && focusLost())
    await tick()
    if (!move) return
    const target = loaded ? document.querySelector<HTMLElement>('h1') : retryButton
    if (loaded && target) target.tabIndex = -1
    target?.focus()
  }
  void fetchPart()

  function retry() {
    retrying = true
    void fetchPart()
  }
</script>

{#if loaded}
  {@render children(loaded.default)}
{:else if failed}
  <div class="page">
    <p class="card" role="alert">{g('app.down')}</p>
    <button class="btn" type="button" bind:this={retryButton} onclick={retry} disabled={retrying}>{retrying ? g('common.loading') : g('app.retry')}</button>
  </div>
{:else}
  <div class="page"><p class="muted" role="status">{g('common.loading')}</p></div>
{/if}
