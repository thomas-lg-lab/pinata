<script lang="ts">
  import { a } from '../i18n/index.svelte'

  let { code = $bindable(), published = $bindable(), saved }: { code: string; published: boolean; saved: string } = $props()
</script>

<section class={['card', { open: !saved || !published }]}>
  <h2>{a('access.title')}</h2>
  <label class="check"><input type="checkbox" bind:checked={published} /> {a('access.published')}</label>
  {#if !published}
    <p><strong>{a('access.closedStrong')}</strong> {a('access.closedText')}</p>
  {:else if !saved}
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
