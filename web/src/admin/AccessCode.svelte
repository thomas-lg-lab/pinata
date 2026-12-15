<script lang="ts">
  import { a } from '../i18n/index.svelte'

  let { code = $bindable(), saved }: { code: string; saved: string } = $props()
</script>

<section class="card" class:open={!saved}>
  <h2>{a('access.title')}</h2>
  {#if !saved}
    <p><strong>{a('access.noneStrong')}</strong> {a('access.noneText')}</p>
  {:else}
    <p class="muted">{a('access.help')}</p>
  {/if}
  <label class="field">{a('access.code')}<input type="text" maxlength="60" autocomplete="off" spellcheck="false" bind:value={code} placeholder={a('access.placeholder')} /></label>
  <p class="muted">{a('access.rule')}</p>
</section>

<style>
  h2 { font-size: 19px; }
  .open { border-color: var(--red); }
</style>
