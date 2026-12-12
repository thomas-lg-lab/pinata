<script lang="ts">
  import { href } from '../lib/router.svelte'
  import { g } from '../i18n/index.svelte'

  let { to = '', label = g('nav.home') }: { to?: string; label?: string } = $props()
</script>

<a class="back" href={href(to)}>
  <span class="icon-btn" aria-hidden="true">
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
  </span>
  {label}
</a>

<style>
  .back { display: inline-flex; align-items: center; gap: 12px; font-weight: 700; font-size: 15px; text-decoration: none; align-self: flex-start; }
</style>
