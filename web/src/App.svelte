<script lang="ts">
  import { tick } from 'svelte'
  import { GAME_PATHS, PAGES } from './lib/routes'
  import { tabShown } from './lib/layout'
  import { withPlaceholders } from './lib/placeholders'
  import Header from './components/Header.svelte'
  import Home from './pages/Home.svelte'
  import Info from './pages/Info.svelte'
  import Rsvp from './pages/Rsvp.svelte'
  import Thanks from './pages/Thanks.svelte'
  import Gallery from './pages/Gallery.svelte'
  import GamesCorner from './pages/GamesCorner.svelte'
  import Lazy from './components/Lazy.svelte'
  import { loadOnce } from './lib/lazy'
  // Guests never open the backstage: its code and its texts load only for organizers.
  const loadAdmin = () => loadOnce(() => import('./admin/Admin.svelte'))
  const loadLogin = () => loadOnce(() => import('./admin/Login.svelte'))
  // Nor every guest plays: each game loads when its page opens.
  const loadBonk = () => import('./pages/games/Bonk.svelte')
  const loadCatch = () => import('./pages/games/Catch.svelte')
  const loadMemory = () => import('./pages/games/Memory.svelte')
  const loadQuiz = () => import('./pages/games/Quiz.svelte')
  const loadDressUp = () => import('./pages/games/DressUp.svelte')
  import Gate from './pages/Gate.svelte'
  import { access, checkAccess } from './lib/access.svelte'
  import { spotlight } from './lib/spotlight'
  import { inPreview, initPreview } from './lib/preview'
  import { route, href } from './lib/router.svelte'
  import { site, loadSite } from './lib/site.svelte'
  import { t } from './lib/texts'
  import { themeOf } from './lib/theme'
  import { applyTheme } from './lib/applyTheme'
  import { g, guestLang, pageLang, registerAdminTexts } from './i18n/index.svelte'
  import { localizeConfig } from './lib/translate'

  let starting = $state(false)
  async function start() {
    starting = true
    // A failed site load must not outlive a retry that ends on the code screen, where the site is not loaded.
    site.error = false
    try {
      if (await checkAccess()) {
        // The preview, and the tab a "view on site" link opens, explain themselves to the organizer ("not shown on
        // this page") with the backstage's texts. Before the site: its arrival starts the search for the text to show.
        // Without them the explanation shows its key, which must not stop the page or the preview from starting.
        if (inPreview || location.hash.includes('show=')) await import('./i18n/adminTexts').then(({ ADMIN_TEXTS }) => registerAdminTexts(ADMIN_TEXTS), () => {})
        await loadSite()
        initPreview()
      }
    } finally {
      starting = false
    }
  }
  void start()

  const page = $derived(route.parts[0] ?? '')
  const arg = $derived(route.parts[1] ?? '')
  const c = $derived(site.record ? withPlaceholders(localizeConfig(site.record.config, guestLang())) : undefined)
  $effect(() => {
    if (site.record) applyTheme(themeOf(site.record.config))
  })
  $effect(() => {
    document.documentElement.lang = pageLang()
  })
  $effect(() => {
    void route.parts
    if (!c) return
    const timer = setTimeout(spotlight, 500)
    return () => clearTimeout(timer)
  })

  // A hash change keeps focus where it was and the same tab title everywhere: screen-reader and keyboard users would
  // not know the page changed. The first view keeps the browser's own start position.
  let shownRoute: string | null = null
  const pageHeading = () => document.querySelector<HTMLElement>('h1') ?? document.querySelector<HTMLElement>('h2')
  function announce(key: string, heading: HTMLElement | null) {
    const base = t('share.title')
    const name = heading?.textContent?.trim()
    document.title = name && key ? `${name} · ${base}` : base
    if (shownRoute !== null && shownRoute !== key && heading) {
      heading.tabIndex = -1
      heading.focus({ preventScroll: true })
    }
    shownRoute = key
  }
  $effect(() => {
    const key = route.parts.join('/')
    if (!c) return
    let observer: MutationObserver | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    void tick().then(() => {
      if (pageHeading()) return announce(key, pageHeading())
      // A page that loads its data first (a backstage tab opened by link, the backstage right after login) draws its
      // heading later: wait for it a little, then name the tab without it.
      observer = new MutationObserver(() => {
        if (!pageHeading()) return
        observer?.disconnect()
        clearTimeout(timer)
        announce(key, pageHeading())
      })
      observer.observe(document.body, { childList: true, subtree: true })
      timer = setTimeout(() => {
        observer?.disconnect()
        announce(key, null)
      }, 3000)
    })
    return () => {
      observer?.disconnect()
      clearTimeout(timer)
    }
  })
</script>

{#if access.error || site.error}
  <div class="page">
    <p class="card" role="alert">{g('app.down')}</p>
    <button class="btn" type="button" onclick={start} disabled={starting}>{starting ? g('common.loading') : g('app.retry')}</button>
  </div>
{:else if !access.info}
  <div class="page"><p class="muted">{g('common.loading')}</p></div>
{:else if !access.info.granted && page === 'backstage'}
  {#await loadLogin()}<div class="page"><p class="muted">{g('common.loading')}</p></div>{:then { default: Login }}<Login onlogin={start} />{:catch}<div class="page"><p class="card">{g('app.down')}</p></div>{/await}
{:else if !access.info.granted}
  <Gate />
{:else if !c}
  <div class="page"><p class="muted">{g('common.loading')}</p></div>
{:else if inPreview && page === 'gate-preview'}
  <Gate preview />
{:else if page === 'backstage'}
  {#await loadAdmin()}<div class="page"><p class="muted">{g('common.loading')}</p></div>{:then { default: Admin }}<Admin tab={arg} />{:catch}<div class="page"><p class="card">{g('app.down')}</p></div>{/await}
{:else if page === 'thanks' && arg}
  <Thanks token={arg} />
{:else}
  <Header>
  <main>
  {#if page === ''}<Home {c} />
  {:else if page === 'info'}<Info {c} />
  {:else if page === 'reply'}{#key arg}<Rsvp {c} token={arg} />{/key}
  {:else if page === 'gallery' && c.pages.gallery}<Gallery />
  {:else if page === 'games' && arg === GAME_PATHS.bonk && c.games.bonk}<Lazy load={loadBonk}>{#snippet children(Bonk)}<Bonk {c} />{/snippet}</Lazy>
  {:else if page === 'games' && arg === GAME_PATHS.catch && c.games.catch}<Lazy load={loadCatch}>{#snippet children(Catch)}<Catch {c} />{/snippet}</Lazy>
  {:else if page === 'games' && arg === GAME_PATHS.memory && c.games.memory}<Lazy load={loadMemory}>{#snippet children(Memory)}<Memory />{/snippet}</Lazy>
  {:else if page === 'games' && arg === GAME_PATHS.quiz && c.games.quiz}<Lazy load={loadQuiz}>{#snippet children(Quiz)}<Quiz {c} />{/snippet}</Lazy>
  {:else if page === 'games' && arg === GAME_PATHS.dressUp && c.games.dressUp}<Lazy load={loadDressUp}>{#snippet children(DressUp)}<DressUp />{/snippet}</Lazy>
  {:else if page === 'games' && tabShown(c, 'games')}<GamesCorner {c} />
  {:else if !PAGES.includes(page) || page === 'thanks' || page === 'gallery' || page === 'games'}
    <div class="page lost">
      <h1>{g('app.lost')}</h1>
      <p>{t('misc.notFound')}</p>
      <a class="btn cta" href={href('')}>{g('common.backHome')}</a>
    </div>
  {/if}
  </main>
  </Header>
{/if}
