<script lang="ts">
  import type { Snippet } from 'svelte'
  import { takeFocus } from '../../lib/focus'
  import { t } from '../../lib/texts'
  import BackHome from '../../components/BackHome.svelte'
  import Leaderboard from '../../components/Leaderboard.svelte'
  import ScoreSubmit from '../../components/ScoreSubmit.svelte'
  import { g } from '../../i18n/index.svelte'

  let {
    game,
    phase,
    score,
    quote,
    onstart,
    onstop,
    describedby,
    announce = '',
    top,
    children,
  }: {
    game: 'bonk' | 'catch'
    phase: 'idle' | 'playing' | 'over'
    score: number
    quote: string
    onstart: () => void
    onstop: () => void
    describedby?: string
    /** Said while the game is not over; the end of the game is always said. */
    announce?: string
    top: Snippet
    children: Snippet
  } = $props()

  let refresh = $state(0)
</script>

<div class="page">
  <BackHome to="games" label={g('games.corner')} />
  <section class="board">
    <div class="top"><h1>{t(`game.${game}.title`)}</h1>{@render top()}</div>
    {@render children()}
    <p class="quote">{quote}</p>
    {#if phase === 'playing'}
      <button class="btn cta" type="button" {@attach takeFocus} onclick={onstop}>{g('games.stop')}</button>
    {:else if phase === 'over'}
      <p class="end" aria-hidden="true">{t(`game.${game}.end`, { score })}</p>
      <ScoreSubmit {game} {score} onsaved={() => refresh++} />
      <button class="btn cta" type="button" aria-describedby={describedby} {@attach takeFocus} onclick={onstart}>{g('games.replay')}</button>
    {:else}
      <button class="btn cta" type="button" aria-describedby={describedby} {@attach takeFocus} onclick={onstart}>{g('games.start')}</button>
    {/if}
    <p class="sr-only" role="status">{phase === 'over' ? t(`game.${game}.end`, { score }) : announce}</p>
  </section>
  <Leaderboard {game} {refresh} />
</div>

<style>
  .board { --focus: var(--sun); background: var(--ink); color: var(--white); border-radius: 24px; padding: 18px; display: flex; flex-direction: column; gap: 14px; }
  .top { display: flex; justify-content: space-between; align-items: center; }
  h1 { font-size: 28px; }
  .quote { min-height: 24px; text-align: center; font-weight: 700; color: var(--sun); }
  .end { text-align: center; }
  .btn.cta { color: var(--ink); }
</style>
