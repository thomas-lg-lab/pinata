<script lang="ts">
  import { g, guestLang, offeredLangs, setGuestLang, LOCALES } from '../i18n/index.svelte'
</script>

{#if offeredLangs().length > 1}
  <div class="langs" role="group" aria-label={g('lang.label')}>
    {#each offeredLangs() as id}
      <button type="button" lang={id} aria-pressed={guestLang() === id} aria-label="{id.toUpperCase()} – {LOCALES[id].label}" title={LOCALES[id].label} onclick={() => setGuestLang(id)}>{id.toUpperCase()}</button>
    {/each}
  </div>
{/if}

<style>
  .langs { display: inline-flex; flex: none; border: 2px solid var(--ink); border-radius: 12px; background: var(--white); overflow: hidden; }
  button { min-width: 44px; min-height: 40px; padding: 0 10px; border: 0; background: transparent; color: var(--ink); font: inherit; font-size: 13px; font-weight: 800; letter-spacing: 0.5px; cursor: pointer; }
  button + button { border-left: 2px solid var(--ink); }
  button[aria-pressed='true'] { background: var(--sun); }
  button:hover:not([aria-pressed='true']) { background: var(--lilac); }
  button:focus-visible { outline: 3px solid var(--plum); outline-offset: -3px; }
</style>
