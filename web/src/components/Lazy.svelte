<script lang="ts" generics="T">
  import { tick, type Snippet } from 'svelte'
  import { loadOnce } from '../lib/lazy'
  import { g } from '../i18n/index.svelte'

  let { load, children }: { load: () => Promise<{ default: T }>; children: Snippet<[T]> } = $props()

  let loaded = $state<{ default: T } | null>(null)
  let failed = $state(false)
  let retrying = $state(false)

  async function fetchPart() {
    const wasRetry = retrying
    try {
      loaded = await loadOnce(load)
      failed = false
      await tick()
      // The retry button went with the error, and what the page mounts may have taken focus: the heading takes it, as on
      // arriving at the page.
      const heading = document.querySelector<HTMLElement>('h1')
      if (wasRetry && heading) {
        heading.tabIndex = -1
        heading.focus()
      }
    } catch {
      failed = true
    } finally {
      retrying = false
    }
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
    <button class="btn" type="button" onclick={retry} disabled={retrying}>{retrying ? g('common.loading') : g('app.retry')}</button>
  </div>
{:else}
  <div class="page"><p class="muted" role="status">{g('common.loading')}</p></div>
{/if}
