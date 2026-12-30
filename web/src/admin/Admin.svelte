<script lang="ts">
  import { checkAccess } from '../lib/access.svelte'
  import { ADMIN_TEXTS } from '../i18n/adminTexts'
  import { confirmLeave } from '../lib/unsaved.svelte'
  import Notice from './Notice.svelte'
  import Login from './Login.svelte'
  import Replies from './Replies.svelte'
  import Messages from './Messages.svelte'
  import Party from './Party.svelte'
  import Games from './Games.svelte'
  import Photos from './Photos.svelte'
  import Appearance from './Appearance.svelte'
  import Checklist from './Checklist.svelte'
  import { loadChecks, blocking } from '../lib/readiness'
  import Texts from './Texts.svelte'
  import UiLang from './UiLang.svelte'
  import { brandLogo } from '../lib/brand'
  import { pb, isOrganizer } from '../lib/pb'
  import { href } from '../lib/router.svelte'
  import { a, g, registerAdminTexts } from '../i18n/index.svelte'

  let { tab: asked = '' }: { tab?: string } = $props()
  registerAdminTexts(ADMIN_TEXTS)
  let landing = $state('')
  const tab = $derived(asked || landing)
  let logged = $state(isOrganizer())

  const ICONS: Record<string, string> = {
    replies: '<path d="M4 13h4l2 3h4l2-3h4"/><path d="M4 13l2-8h12l2 8v6H4z"/>',
    messages: '<path d="M4 5h16v11H9l-5 4z"/>',
    photos: '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="M20 16l-5-5-8 8"/>',
    games: '<rect x="3" y="8" width="18" height="10" rx="4"/><path d="M8 11v4"/><path d="M6 13h4"/><path d="M15.5 12h.01"/><path d="M17.5 14h.01"/>',
    party: '<rect x="4" y="6" width="16" height="14" rx="2"/><path d="M4 10h16"/><path d="M9 3v4"/><path d="M15 3v4"/>',
    appearance: '<path d="M12 4a8 8 0 1 0 0 16c1 0 1.5-.8 1.2-1.6-.4-1 .3-2.4 1.6-2.4H17a3 3 0 0 0 3-3c0-5-3.6-9-8-9z"/><circle cx="8.5" cy="11" r="1"/><circle cx="12" cy="8" r="1"/><circle cx="15.5" cy="11" r="1"/>',
    checklist: '<path d="M9 6h11"/><path d="M9 12h11"/><path d="M9 18h11"/><path d="M4 6l1 1 2-2"/><path d="M4 12l1 1 2-2"/><path d="M4 18l1 1 2-2"/>',
    texts: '<path d="M5 6h14"/><path d="M5 11h14"/><path d="M5 16h9"/>',
    site: '<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5H5V6h5"/>',
    logout: '<path d="M15 4h4v16h-4"/><path d="M10 8l-4 4 4 4"/><path d="M6 12h10"/>',
  }

  const groups = $derived([
    { title: a('nav.guests'), tabs: [{ id: 'replies', label: a('nav.replies') }, { id: 'messages', label: a('nav.messages') }, { id: 'photos', label: a('nav.photos') }] },
    { title: a('nav.site'), tabs: [{ id: 'checklist', label: a('nav.ready') }, { id: 'party', label: a('nav.party') }, { id: 'games', label: a('nav.games') }, { id: 'texts', label: a('nav.texts') }, { id: 'appearance', label: a('nav.appearance') }] },
  ])

  const siteTabs = $derived(groups[1].tabs)
  const onSiteTab = $derived(siteTabs.some((t) => t.id === tab))
  let more = $state(false)
  $effect(() => {
    void tab
    more = false
  })

  const who = $derived(String(pb.authStore.record?.name || pb.authStore.record?.email || ''))

  $effect(() => {
    if (logged) {
      // Only a refusal ends the session: a network cut or a rate limit says nothing about the token.
      pb.collection('organizers').authRefresh().catch((err: { status?: number }) => {
        if (err?.status !== 401 && err?.status !== 403) return
        pb.authStore.clear()
        logged = false
      })
    }
  })

  let pending = $state(0)
  let todo = $state(0)
  // Not state: the landing already counted what is left, and the tab it opens must not fetch the checks again.
  let counted = false
  $effect(() => {
    if (!logged || asked || landing) return
    loadChecks()
      .then((list) => {
        todo = blocking(list)
        counted = true
        landing = todo > 0 ? 'checklist' : 'replies'
      })
      .catch(() => (landing = 'replies'))
  })
  $effect(() => {
    void tab
    if (!logged || !tab || tab === 'checklist') return
    if (counted) {
      counted = false
      return
    }
    loadChecks().then((list) => (todo = blocking(list))).catch(() => {})
  })
  $effect(() => {
    void tab
    if (!logged) return
    pb.collection('photos')
      .getList(1, 1, { filter: 'status = "pending"', fields: 'id' })
      .then((r) => (pending = r.totalItems))
      .catch(() => {})
  })

  function logout() {
    if (!confirmLeave() || !confirm(a('nav.logoutConfirm'))) return
    pb.authStore.clear()
    logged = false
    // An organizer needs no code. Logged out, this tab must ask for it again before showing the site.
    void checkAccess()
  }
</script>

{#snippet icon(name: string, size: number)}
  <!-- eslint-disable-next-line svelte/no-at-html-tags -- ICONS is a constant of this file, never user input -->
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">{@html ICONS[name]}</svg>
{/snippet}

{#if !logged}
  <Login onlogin={() => (logged = true)} />
{:else}
  <div class="shell">
    <header class="mtop">
      <span class="badge">{brandLogo()}</span>
      <span class="title">{a('nav.backstage')}</span>
      <UiLang dark />
      <a class="square" href={href('')} aria-label={a('nav.viewSite')} title={a('nav.viewSite')}>{@render icon('site', 18)}</a>
    </header>
    <nav class="side" aria-label={a('nav.area')}>
      <div class="brand">
        <span class="badge">{brandLogo()}</span>
        <span class="brand-text">
          <span class="title">{a('nav.backstage')}</span>
          <a class="site" href={href('')}>{a('nav.viewSite')} {@render icon('site', 13)}</a>
        </span>
        <span class="brand-lang"><UiLang dark /></span>
      </div>
      {#each groups as group}
        <p class="group">{group.title}</p>
        {#each group.tabs as t}
          <a class="tab" href={href('backstage/' + t.id)} aria-current={tab === t.id ? 'page' : undefined}>
            {@render icon(t.id, 18)}
            {t.label}
            {#if t.id === 'photos' && pending}<span class="count" title="{pending} {a('nav.toReview')}">{pending}<span class="sr-only"> {a('nav.toReview')}</span></span>{/if}
            {#if t.id === 'checklist' && todo}<span class="count alert" title={a('ready.blocking', { n: todo })}>{todo}<span class="sr-only"> {a('ready.blocking', { n: todo })}</span></span>{/if}
          </a>
        {/each}
      {/each}
      <div class="me">
        <span class="avatar" aria-hidden="true">{who.charAt(0).toUpperCase()}</span>
        <span class="name">{who}</span>
        <button class="out" type="button" aria-label={a('nav.logout')} title={a('nav.logout')} onclick={logout}>{@render icon('logout', 18)}</button>
      </div>
    </nav>
    <main>
      {#if !tab}<p class="muted">{g('common.loading')}</p>
      {:else if tab === 'messages'}<Messages />
      {:else if tab === 'party'}<Party />
      {:else if tab === 'games'}<Games />
      {:else if tab === 'photos'}<Photos onpending={(n) => (pending = n)} />
      {:else if tab === 'appearance'}<Appearance />
      {:else if tab === 'checklist'}<Checklist onblocking={(n) => (todo = n)} />
      {:else if tab === 'texts'}<Texts />
      {:else}<Replies />{/if}
      <Notice />
    </main>
  </div>

  <nav class="mbar" aria-label={a('nav.area')}>
    {#each groups[0].tabs as t}
      <a class="mtab" href={href('backstage/' + t.id)} aria-current={tab === t.id ? 'page' : undefined}>
        {@render icon(t.id, 20)}
        {t.label}
        {#if t.id === 'photos' && pending}<span class="dot">{pending}<span class="sr-only"> {a('nav.toReview')}</span></span>{/if}
      </a>
    {/each}
    <button class={['mtab', { on: onSiteTab }]} type="button" aria-expanded={more} aria-controls="mmore" onclick={() => (more = !more)}>
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>
      {a('nav.site')}
      {#if todo}<span class="dot alert">{todo}<span class="sr-only"> {a('ready.blocking', { n: todo })}</span></span>{/if}
    </button>
  </nav>
  {#if more}
    <button class="scrim" type="button" aria-label={a('nav.close')} onclick={() => (more = false)}></button>
    <div class="sheet" id="mmore">
      <div class="me top">
        <span class="avatar" aria-hidden="true">{who.charAt(0).toUpperCase()}</span>
        <span class="name">{who}</span>
        <button class="out-text" type="button" onclick={logout}>{a('nav.logout')}</button>
      </div>
      <p class="group">{a('nav.site')}</p>
      {#each siteTabs as t}
        <a class="tab" href={href('backstage/' + t.id)} aria-current={tab === t.id ? 'page' : undefined}>{@render icon(t.id, 18)}{t.label}{#if t.id === 'checklist' && todo}<span class="count alert">{todo}</span>{/if}</a>
      {/each}
    </div>
  {/if}
{/if}

<style>
  .shell { max-width: 1280px; margin: 0 auto; padding: 24px; display: flex; gap: 24px; align-items: flex-start; }
  .side { --focus: var(--sun); flex: none; width: 248px; box-sizing: border-box; position: sticky; top: 24px; min-height: calc(100dvh - 48px); background: var(--ink); color: var(--white); border-radius: 24px; padding: 18px 14px; display: flex; flex-direction: column; gap: 2px; }
  .brand { display: flex; align-items: center; gap: 10px; padding: 0 6px; }
  .badge { width: 40px; height: 40px; flex: none; border-radius: 50%; background: var(--pink); border: 2px solid var(--white); color: var(--ink); display: flex; align-items: center; justify-content: center; font-family: var(--display); font-weight: 800; font-size: 14px; }
  .brand-text { display: flex; flex-direction: column; }
  .title { font-family: var(--display); font-weight: 800; font-size: 18px; }
  .site { color: var(--on-night); font-size: 13px; display: inline-flex; align-items: center; gap: 4px; min-height: 24px; }
  .site:hover { color: var(--white); }
  .group { margin: 14px 12px 4px; font-size: 11px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; color: var(--on-night); }
  .tab { min-height: 42px; padding: 0 12px; border-radius: 12px; color: var(--white); display: flex; align-items: center; gap: 12px; text-decoration: none; font-weight: 500; font-size: 15px; }
  .tab svg { flex: none; }
  .tab[aria-current='page'] { background: var(--sun); color: var(--ink); font-weight: 700; }
  .tab:hover:not([aria-current='page']) { background: var(--night-2); color: var(--white); }
  .count { margin-left: auto; min-width: 22px; height: 22px; box-sizing: border-box; padding: 0 7px; border-radius: 999px; background: var(--pink); color: var(--ink); font-size: 12px; font-weight: 700; display: flex; align-items: center; justify-content: center; }
  .count.alert, .dot.alert { background: var(--red); color: var(--white); }
  .me { margin-top: auto; display: flex; align-items: center; gap: 10px; padding: 12px 6px 0; border-top: 1px solid var(--night-2); }
  .brand-lang { margin-left: auto; }
  .avatar { width: 34px; height: 34px; flex: none; border-radius: 50%; background: var(--lilac); color: var(--ink); display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 13px; }
  .name { flex: 1; min-width: 0; font-size: 13px; color: var(--on-night); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .out { width: 44px; height: 44px; flex: none; border-radius: 12px; border: 0; background: var(--night-2); color: var(--white); display: flex; align-items: center; justify-content: center; cursor: pointer; }
  .out:hover { background: var(--pink); color: var(--ink); }
  main { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 20px; }
  .mtop, .mbar, .sheet, .scrim { display: none; }
  @media (max-width: 760px) {
    /* The sticky header of a tab stays below the top bar: the bar's height is fixed so the two never drift apart. */
    .shell { --bar: 68px; padding: 0 16px 104px; gap: 16px; flex-wrap: wrap; }
    main { flex: 1 1 100%; }
    .side { display: none; }
    .mtop { --focus: var(--sun); display: flex; align-items: center; gap: 10px; margin: 0 -16px; padding: 12px 16px; background: var(--ink); color: var(--white); flex: 1 1 100%; position: sticky; top: 0; z-index: 5; height: var(--bar); }
    .mtop .title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .square { width: 44px; height: 44px; border-radius: 12px; background: var(--night-2); color: var(--white); display: flex; align-items: center; justify-content: center; }
    .mbar { --focus: var(--sun); display: flex; gap: 2px; position: fixed; left: 10px; right: 10px; bottom: calc(10px + env(safe-area-inset-bottom)); z-index: 20; background: var(--ink); border-radius: 22px; padding: 6px; box-shadow: 0 6px 0 color-mix(in srgb, var(--ink) 15%, transparent); }
    .mtab { position: relative; flex: 1; min-width: 0; min-height: 56px; border: 0; border-radius: 14px; background: none; color: var(--on-night); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; text-decoration: none; font: inherit; font-size: 11px; font-weight: 700; cursor: pointer; }
    .mtab[aria-current='page'], .mtab.on { background: var(--sun); color: var(--ink); }
    .mtab[aria-expanded='true'] { background: var(--night-2); color: var(--white); }
    .dot { position: absolute; top: 2px; right: calc(50% - 22px); min-width: 18px; height: 18px; box-sizing: border-box; padding: 0 5px; border-radius: 999px; background: var(--pink); color: var(--ink); font-size: 11px; display: flex; align-items: center; justify-content: center; }
    .scrim { display: block; position: fixed; inset: 0; z-index: 18; border: 0; background: color-mix(in srgb, var(--ink) 55%, transparent); cursor: pointer; }
    .sheet { --focus: var(--sun); display: flex; flex-direction: column; gap: 2px; position: fixed; left: 10px; right: 10px; bottom: calc(86px + env(safe-area-inset-bottom)); z-index: 19; background: var(--ink); color: var(--white); border-radius: 22px; padding: 10px 10px 12px; }
    .sheet .group { margin-top: 4px; }
    .me.top { margin: 0 0 4px; padding: 4px 6px 12px; border-top: 0; border-bottom: 1px solid var(--night-2); }
    .out-text { min-height: 44px; padding: 0 12px; border-radius: 12px; border: 0; background: var(--night-2); color: var(--white); font: inherit; font-size: 13px; font-weight: 700; cursor: pointer; }
    .out-text:hover { background: var(--pink); color: var(--ink); }
  }
</style>
