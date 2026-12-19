<script lang="ts">
  import { takeFocus } from '../../lib/focus'
  import { t, fill } from '../../lib/person.svelte'
  import { onDestroy } from 'svelte'
  import BackHome from '../../components/BackHome.svelte'
  import Face from '../../components/Face.svelte'
  import Leaderboard from '../../components/Leaderboard.svelte'
  import ScoreSubmit from '../../components/ScoreSubmit.svelte'
  import type { SiteConfig } from '../../lib/types'
  import { g } from '../../i18n/index.svelte'

  let { c }: { c: SiteConfig } = $props()

  const DURATION = 30
  let phase = $state<'idle' | 'playing' | 'over'>('idle')
  let score = $state(0)
  let left = $state(DURATION)
  let hole = $state(-1)
  let quote = $state(t('game.bonk.intro'))
  let refresh = $state(0)
  let tick: ReturnType<typeof setInterval> | undefined
  let pop: ReturnType<typeof setTimeout> | undefined
  let missed = $state(-1)
  let missTimer: ReturnType<typeof setTimeout> | undefined
  let relaxed = $state(matchMedia('(prefers-reduced-motion: reduce)').matches)

  function nextHole() {
    let n = hole
    while (n === hole) n = Math.floor(Math.random() * 9)
    hole = n
    clearTimeout(pop)
    if (relaxed) return
    const speed = Math.max(420, 1000 - score * 18)
    pop = setTimeout(nextHole, speed)
  }

  function start() {
    score = 0
    left = DURATION
    phase = 'playing'
    nextHole()
    tick = setInterval(() => {
      left -= 1
      if (left <= 0) stop()
    }, 1000)
  }

  function stop() {
    clearInterval(tick)
    clearTimeout(pop)
    hole = -1
    phase = 'over'
  }

  function hit(i: number) {
    if (phase !== 'playing') return
    if (i !== hole) {
      missed = i
      clearTimeout(missTimer)
      missTimer = setTimeout(() => (missed = -1), 350)
      return
    }
    score += 1
    const quotes = c.quotes.length ? c.quotes : [g('bonk.defaultQuote')]
    quote = quotes[(score - 1) % quotes.length]
    nextHole()
  }

  onDestroy(() => {
    clearInterval(tick)
    clearTimeout(pop)
    clearTimeout(missTimer)
  })
</script>

<div class="page">
  <BackHome to="games" label={g('games.corner')} />
  <section class="board">
    <div class="top"><h1>{t('game.bonk.title')}</h1><span class="pill">{DURATION} s</span></div>
    <div class="stats">
      <span>{g('bonk.score')} <b>{score}</b></span>
      <span>{g('bonk.time')} <b>0:{String(left).padStart(2, '0')}</b></span>
    </div>
    <label class="pace"><input type="checkbox" bind:checked={relaxed} disabled={phase === 'playing'} /> {g('bonk.relaxed')}</label>
    <div class="holes">
      {#each Array(9) as _, i}
        <button type="button" class="hole" class:up={hole === i} class:miss={missed === i} aria-label={hole === i ? fill(g('bonk.hit', { n: i + 1 })) : g('bonk.empty', { n: i + 1 })} onpointerdown={() => hit(i)} onclick={(e) => { if (e.detail === 0) hit(i) }}>
          {#if hole === i}<span class="head"><Face size={72} label="" /></span>{/if}
        </button>
      {/each}
    </div>
    <p class="quote">{quote}</p>
    {#if phase === 'playing'}
      <button class="btn cta" type="button" {@attach takeFocus} onclick={stop}>{g('games.stop')}</button>
    {:else if phase === 'over'}
      <p class="end" aria-hidden="true">{t('game.bonk.end', { score })}</p>
      <ScoreSubmit game="bonk" {score} onsaved={() => refresh++} />
      <button class="btn cta" type="button" {@attach takeFocus} onclick={start}>{g('games.replay')}</button>
    {:else}
      <button class="btn cta" type="button" {@attach takeFocus} onclick={start}>{g('games.start')}</button>
    {/if}
    <!-- At the normal pace the head moves on before the sentence would be read: it is said only when it waits. -->
    <p class="sr-only" role="status">{phase === 'over' ? t('game.bonk.end', { score }) : phase === 'playing' && relaxed && hole >= 0 ? g('bonk.where', { n: hole + 1 }) : ''}</p>
  </section>
  <Leaderboard game="bonk" {refresh} />
</div>

<style>
  .board { --focus: var(--sun); background: var(--ink); color: var(--white); border-radius: 24px; padding: 18px; display: flex; flex-direction: column; gap: 14px; }
  .top { display: flex; justify-content: space-between; align-items: center; }
  h1 { font-size: 28px; }
  .pill { background: var(--sun); color: var(--ink); border-radius: 999px; padding: 4px 12px; font-weight: 700; font-size: 13px; }
  .stats { display: flex; justify-content: space-between; font-weight: 700; }
  .pace { display: flex; align-items: center; gap: 10px; min-height: 44px; font-weight: 700; }
  .pace input { width: 22px; height: 22px; accent-color: var(--sun); }
  .stats b { color: var(--sun); font-size: 20px; }
  .holes { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; touch-action: manipulation; }
  .hole { aspect-ratio: 1 / 1; border-radius: 50%; border: 3px solid var(--on-night); background: var(--night-2); cursor: pointer; display: flex; align-items: center; justify-content: center; padding: 0; overflow: hidden; }
  .hole.up { border-color: var(--sun); }
  .hole.miss { border-color: var(--red); animation: shake 0.3s; }
  @keyframes shake { 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }
  .head { animation: pop 0.12s ease-out; }
  @keyframes pop { from { transform: translateY(60%) scale(0.6); } to { transform: none; } }
  .quote { min-height: 24px; text-align: center; font-weight: 700; color: var(--sun); }
  .end { text-align: center; }
  .btn.cta { color: var(--ink); }
</style>
