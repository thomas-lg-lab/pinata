<script lang="ts">
  import { gamePath } from '../lib/routes'
  import { t } from '../lib/texts'
  import { displayName } from '../lib/person'
  import Countdown from '../components/Countdown.svelte'
  import Face from '../components/Face.svelte'
  import HeadRain from '../components/HeadRain.svelte'
  import { href } from '../lib/router.svelte'
  import { savedToken } from '../lib/myrsvp'
  import { siteImage } from '../lib/site.svelte'
  import { pb } from '../lib/pb'
  import type { Score } from '../lib/types'
  import type { SiteConfig } from '../lib/types'
  import { g } from '../i18n/index.svelte'
  import { isShown, visibleBlocks } from '../lib/layout'
  import type { Snippet } from 'svelte'

  let { c }: { c: SiteConfig } = $props()

  const hero = $derived(siteImage('hero', '800x0'))
  const token = savedToken()
  let taps = $state(0)
  let best = $state<Score | null>(null)

  $effect(() => {
    if (!c.games.bonk) return
    pb.collection('scores')
      .getList<Score>(1, 1, { filter: 'game = "bonk" && hidden = false', sort: '-score,created' })
      .then((res) => (best = res.items[0] ?? null))
      .catch(() => {})
  })

  const recordText = $derived.by(() => {
    const host = c.hostRecord?.bonk ?? null
    if (best && (host === null || best.score > host)) return `${best.score} (${best.name})`
    if (host !== null) return `${host} (${displayName()})`
    return ''
  })
  let raining = $state(false)

  function tapName() {
    taps += 1
    if (taps >= 5) {
      taps = 0
      raining = true
    }
  }

  const blocks: Record<string, Snippet> = { intro, hero: heroBlock, countdown, rsvp, essentials, game, warning, footer }
</script>

<div class="page">
  {#each visibleBlocks(c, 'home') as id (id)}{@render blocks[id]?.()}{/each}
</div>

{#snippet intro()}
  <section class="intro">
    <span class="sticker">{t('home.sticker')}</span>
    <h1>{#if c.jokes.headRain}<button class="name" onclick={tapName}>{displayName()}</button>{:else}{displayName()}{/if} {t('home.titleRest')}</h1>
    <p class="lead">{t('home.lead')}</p>
  </section>
{/snippet}
{#snippet heroBlock()}
  <div class="hero-wrap">
    <div class="slot hero">
      {#if hero}<img src={hero} alt={t('home.heroAlt')} />{:else}{t('home.heroPlaceholder')}{/if}
    </div>
    <span class="tag">{t('home.heroTag')}</span>
  </div>
{/snippet}
{#snippet countdown()}
  <Countdown date={c.eventDate} label={c.startLabel ? g('home.dateAt', { date: c.dateLabel, time: c.startLabel }) : c.dateLabel} />
{/snippet}
{#snippet rsvp()}
  <div class="cta-block">
    <a class="btn cta" href={href(token ? 'reply/' + token : 'reply')}>
      {token ? g('home.editReply') : g('common.rsvp')}
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
    </a>
    {#if c.rsvpDeadline}<p class="center">{g('home.deadline', { date: c.rsvpDeadline })}</p>{/if}
  </div>
{/snippet}
{#snippet essentials()}
  <section class="essentials">
    <h2>{g('home.essentials')}</h2>
    <div class="grid">
      <div class="card"><span class="label">{g('common.when')}</span><strong>{c.dateLabel}</strong><span>{g('home.from', { time: c.startLabel })}</span></div>
      <div class="card"><span class="label">{g('common.where')}</span><strong>{c.venueName || c.address || c.city}</strong>{#if c.city && (c.venueName || c.address)}<span>{c.city}</span>{/if}</div>
      {#if c.dressCode.trim() && isShown(c, 'infos', 'dressCode')}<div class="card sun span"><span class="label">{g('common.dressCode')}</span><strong>{c.dressCode}</strong></div>{/if}
    </div>
    <a class="more" href={href('info')}>{g('home.allInfos')}</a>
  </section>
{/snippet}
{#snippet game()}
  {#if c.games.bonk}
    <section class="card game">
      <Face size={84} />
      <div class="game-text">
        <h2>{t('home.gameTitle')}</h2>
        <p>{t('home.gameText')}{#if recordText}{' '}{g('home.currentRecord', { record: recordText })}{/if}</p>
        <a class="more" href={href(gamePath('bonk'))}>{g('home.play')}</a>
      </div>
    </section>
  {/if}
{/snippet}
{#snippet warning()}
  <p class="warning"><strong>{g('home.warning')}</strong> {t('home.warning')}</p>
{/snippet}
{#snippet footer()}
  {#if c.signature}
    <footer>
      <p class="muted">{g('home.signature', { by: c.signature })}</p>
    </footer>
  {/if}
{/snippet}

<HeadRain active={raining} ondone={() => (raining = false)} />

<style>
  .intro { display: flex; flex-direction: column; gap: 14px; }
  .name { all: unset; cursor: pointer; }
  .name:focus-visible { outline: 3px solid var(--plum); }
  .lead { font-size: 18px; }
  .hero-wrap { position: relative; margin-top: 6px; }
  .hero { width: 100%; aspect-ratio: 4 / 5; border-radius: 28px; border-width: 3px; box-shadow: 6px 6px 0 var(--ink); }
  .tag {
    position: absolute;
    right: 18px;
    bottom: -18px;
    background: var(--pink);
    border: 2px solid var(--ink);
    border-radius: 14px;
    padding: 8px 12px;
    font-family: var(--display);
    font-weight: 800;
    transform: rotate(6deg);
  }
  .cta-block { display: flex; flex-direction: column; gap: 8px; }
  .center { text-align: center; font-size: 14px; }
  .essentials { display: flex; flex-direction: column; gap: 12px; margin-top: 12px; }
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .grid .card { padding: 14px; gap: 4px; border-radius: 18px; }
  .span { grid-column: span 2; }
  .more { font-weight: 700; min-height: 44px; display: inline-flex; align-items: center; align-self: flex-start; }
  .game { flex-direction: row; align-items: center; gap: 14px; }
  .game h2 { font-size: 20px; }
  .game-text { display: flex; flex-direction: column; gap: 4px; }
  footer { display: flex; flex-direction: column; gap: 10px; margin-top: 18px; }
  .warning { border: 2px dashed var(--ink); border-radius: 14px; padding: 12px; font-size: 13px; margin: 18px 0 0; }
  .warning + footer { margin-top: 0; }
  footer .muted { font-size: 13px; }
</style>
