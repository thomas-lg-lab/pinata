<script lang="ts">
  import { a, uiLang, setUiLang, LOCALES, LOCALE_IDS, isLocale } from '../i18n/index.svelte'

  let { dark = false }: { dark?: boolean } = $props()
</script>

<span class={['lang', { dark }]} title={a('lang.label')}>
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9" /><path d="M3 12h18" /><path d="M12 3a14 14 0 0 1 0 18" /><path d="M12 3a14 14 0 0 0 0 18" /></svg>
  <span class="code" aria-hidden="true">{uiLang().toUpperCase()}</span>
  <select aria-label={a('lang.label')} value={uiLang()} onchange={(e) => isLocale(e.currentTarget.value) && setUiLang(e.currentTarget.value)}>
    {#each LOCALE_IDS as id}<option value={id}>{LOCALES[id].label}</option>{/each}
  </select>
</span>

<style>
  .lang { position: relative; flex: none; display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 12px; border-radius: 12px; border: 2px solid var(--ink); background: var(--white); color: var(--ink); font-weight: 700; font-size: 13px; letter-spacing: 0.5px; }
  .lang.dark { border-color: transparent; background: var(--night-2); color: var(--white); }
  .lang:hover { background: var(--sun); color: var(--ink); }
  .lang:focus-within { outline: 3px solid var(--focus, var(--plum)); outline-offset: 2px; }
  /* The native select sits invisibly on top so the system picker and keyboard support stay intact. */
  select { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; border: 0; margin: 0; padding: 0; font-size: 16px; }
  option { color: var(--ink); background: var(--white); }
</style>
