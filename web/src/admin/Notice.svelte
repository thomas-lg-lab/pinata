<script lang="ts">
  import { notice } from '../lib/notify.svelte'
</script>

<div class="notice-zone" aria-live="polite">
  {#key notice.n}
    {#if notice.text}
      <p class="notice {notice.kind}" role={notice.kind === 'error' ? 'alert' : 'status'}>
        <span class="mark" aria-hidden="true">{notice.kind === 'ok' ? '✓' : '!'}</span>{notice.text}
      </p>
    {/if}
  {/key}
</div>

<style>
  .notice-zone { position: fixed; left: 0; right: 0; bottom: 24px; display: flex; justify-content: center; pointer-events: none; z-index: 50; padding: 0 16px; }
  .notice { margin: 0; display: flex; align-items: center; gap: 10px; max-width: 520px; padding: 12px 18px; border: 3px solid var(--ink); border-radius: 16px; box-shadow: 4px 4px 0 var(--ink); font-weight: 700; animation: pop 0.25s ease-out; }
  .notice.ok { background: var(--sun); color: var(--ink); }
  .notice.error { background: var(--white); color: var(--red); border-color: var(--red); box-shadow: 4px 4px 0 var(--red); }
  .mark { flex: none; display: grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; background: var(--ink); color: var(--white); font-size: 15px; }
  .error .mark { background: var(--red); }
  @keyframes pop { from { transform: translateY(16px) scale(0.96); opacity: 0; } to { transform: none; opacity: 1; } }
  @media (max-width: 759px) { .notice-zone { bottom: calc(96px + env(safe-area-inset-bottom)); } }
  @media (prefers-reduced-motion: reduce) { .notice { animation: none; } }
</style>
