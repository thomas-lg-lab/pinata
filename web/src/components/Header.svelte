<script lang="ts">
  import { brandLogo, brandName } from '../lib/person.svelte'
  import { href, route } from '../lib/router.svelte'
  import { savedToken } from '../lib/myrsvp'
  import { g } from '../i18n/index.svelte'
  import { config } from '../lib/site.svelte'
  import { tabShown } from '../lib/layout'
  import type { Snippet } from 'svelte'
  import GuestLang from './GuestLang.svelte'

  /** The page goes between the brand and the tab bar: the bar sits at the bottom of the screen, so it is read and reached last. */
  let { children }: { children: Snippet } = $props()

  const ICONS: Record<string, string> = {
    '': '<path d="M4 11l8-7 8 7"/><path d="M6 10v10h12V10"/>',
    info: '<path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    reply: '<path d="M5 12l5 5 9-10"/>',
    gallery: '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="M20 16l-5-5-8 8"/>',
    games: '<rect x="3" y="8" width="18" height="10" rx="4"/><path d="M8 11v4"/><path d="M6 13h4"/><path d="M15 12h.01"/><path d="M17 14h.01"/>',
  }

  const current = $derived(route.parts[0] ?? '')
  const token = $derived((void route.parts, savedToken()))

  const left = $derived([
    { path: '', label: g('nav.home') },
    { path: 'info', label: g('nav.infos') },
  ])
  const right = $derived(
    ([
      { path: 'gallery', label: g('nav.gallery') },
      { path: 'games', label: g('nav.games') },
    ] as const).filter((link) => { const c = config(); return !c || tabShown(c, link.path) }),
  )
  /** Empty slots keep the reply button in the middle when a page is switched off. */
  const gaps = $derived(Math.max(0, left.length - right.length))
</script>

{#snippet icon(name: string, size: number)}
  <!-- eslint-disable-next-line svelte/no-at-html-tags -- ICONS is a constant of this file, never user input -->
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">{@html ICONS[name]}</svg>
{/snippet}

{#snippet tab(link: { path: string; label: string })}
  <a class="tab" href={href(link.path)} aria-current={current === link.path ? 'page' : undefined}>
    {@render icon(link.path, 20)}
    {link.label}
  </a>
{/snippet}

<header>
  <a class="brand" href={href('')}>
    <span class="badge">{brandLogo()}</span>
    {brandName()}
  </a>
  <GuestLang />
</header>

{@render children()}

<nav class="gbar" aria-label={g('nav.main')}>
  {#each left as link}{@render tab(link)}{/each}
  <a class="rsvp" href={href(token ? 'reply/' + token : 'reply')} aria-current={current === 'reply' ? 'page' : undefined}>
    <span class="bubble">{@render icon('reply', 26)}</span>
    {token ? g('nav.myReply') : g('nav.reply')}
  </a>
  {#each right as link}{@render tab(link)}{/each}
  {#each { length: gaps } as _}<span class="tab gap" aria-hidden="true"></span>{/each}
</nav>

<style>
  header {
    max-width: 560px;
    margin: 0 auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 16px 20px 0;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 8px;
    text-decoration: none;
    font-family: var(--display);
    font-weight: 800;
    font-size: 20px;
  }
  .badge {
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: var(--pink);
    border: 2px solid var(--ink);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 15px;
  }
  .gbar {
    position: fixed;
    z-index: 30;
    left: 50%;
    transform: translateX(-50%);
    bottom: calc(12px + env(safe-area-inset-bottom));
    width: calc(100% - 24px);
    max-width: 520px;
    box-sizing: border-box;
    background: var(--white);
    border: 3px solid var(--ink);
    border-radius: 24px;
    box-shadow: 5px 5px 0 var(--ink);
    padding: 6px;
    display: flex;
    align-items: center;
    gap: 2px;
  }
  .tab {
    flex: 1;
    min-width: 0;
    min-height: 56px;
    border-radius: 14px;
    color: var(--ink);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    text-decoration: none;
    font-size: 11px;
    font-weight: 700;
  }
  .tab[aria-current='page'] { background: var(--sun); }
  .tab.gap { pointer-events: none; }
  .tab:hover:not([aria-current='page']) { background: var(--lilac); color: var(--ink); }
  .rsvp {
    flex: 1.2;
    margin-top: -28px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    color: var(--ink);
    text-decoration: none;
    font-size: 11px;
    font-weight: 800;
    white-space: nowrap;
  }
  .bubble {
    width: 60px;
    height: 60px;
    box-sizing: border-box;
    border-radius: 50%;
    background: var(--pink);
    border: 3px solid var(--ink);
    box-shadow: 0 4px 0 var(--ink);
    display: flex;
    align-items: center;
    justify-content: center;
    transition: transform 0.15s;
  }
  .rsvp:hover .bubble { transform: translateY(-2px); }
  .rsvp:hover { color: var(--ink); }
  .rsvp[aria-current='page'] .bubble { background: var(--sun); }
  :global(body:has(.gbar) .page) { padding-bottom: calc(120px + env(safe-area-inset-bottom)); }
</style>
