<script lang="ts">
  import { takeFocus } from '../../lib/focus'
  import { frameStep } from '../../lib/frame'
  import { t } from '../../lib/person.svelte'
  import { onDestroy } from 'svelte'
  import BackHome from '../../components/BackHome.svelte'
  import Face from '../../components/Face.svelte'
  import Leaderboard from '../../components/Leaderboard.svelte'
  import ScoreSubmit from '../../components/ScoreSubmit.svelte'
  import type { SiteConfig } from '../../lib/types'
  import { g } from '../../i18n/index.svelte'

  let { c }: { c: SiteConfig } = $props()

  const DURATION = 30
  const SIZE = 76
  let arena: HTMLDivElement | undefined = $state()
  let phase = $state<'idle' | 'playing' | 'over'>('idle')
  let score = $state(0)
  let left = $state(DURATION)
  let x = $state(40)
  let y = $state(40)
  let vx = 2.2
  let vy = 1.7
  let quote = $state(t('game.catch.intro'))
  let refresh = $state(0)
  let frame = 0
  let last = 0
  let tick: ReturnType<typeof setInterval> | undefined
  let missed = $state(false)
  let missTimer: ReturnType<typeof setTimeout> | undefined

  function miss(e: PointerEvent) {
    if (phase !== 'playing' || (e.target as Element).closest('.ball')) return
    missed = true
    clearTimeout(missTimer)
    missTimer = setTimeout(() => (missed = false), 350)
  }

  // vx and vy are in pixels per 60 Hz frame.
  function loop(now: number) {
    if (!arena) return
    const w = arena.clientWidth - SIZE
    const h = arena.clientHeight - SIZE
    const step = frameStep(now, last)
    last = now
    x += vx * step
    y += vy * step
    if (x < 0 || x > w) { vx = -vx; x = Math.min(Math.max(x, 0), w) }
    if (y < 0 || y > h) { vy = -vy; y = Math.min(Math.max(y, 0), h) }
    frame = requestAnimationFrame(loop)
  }

  function start() {
    score = 0
    left = DURATION
    vx = 2.2
    vy = 1.7
    phase = 'playing'
    cancelAnimationFrame(frame)
    last = 0
    frame = requestAnimationFrame(loop)
    tick = setInterval(() => {
      left -= 1
      if (left <= 0) stop()
    }, 1000)
  }

  function stop() {
    clearInterval(tick)
    cancelAnimationFrame(frame)
    phase = 'over'
  }

  // A second finger landing while the first is down would count the same catch twice.
  function hit(e: PointerEvent) {
    if (phase !== 'playing' || !e.isPrimary) return
    score += 1
    vx *= 1.12
    vy *= 1.12
    if (Math.random() > 0.5) vx = -vx
    const quotes = c.quotes.length ? c.quotes : [g('catch.defaultQuote')]
    quote = quotes[(score - 1) % quotes.length]
  }

  onDestroy(() => {
    clearInterval(tick)
    cancelAnimationFrame(frame)
    clearTimeout(missTimer)
  })
</script>

<div class="page">
  <BackHome to="games" label={g('games.corner')} />
  <section class="board">
    <div class="top"><h1>{t('game.catch.title')}</h1><span class="stats">{score} · 0:{String(left).padStart(2, '0')}</span></div>
    <p class="how" id="catch-how">{g('catch.pointerOnly')}</p>
    <!-- A key press would count a catch wherever the head is: pointer only, so hidden from screen readers rather than a control that does nothing. -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="arena" class:miss={missed} bind:this={arena} onpointerdown={miss} aria-hidden="true">
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="ball" style:transform="translate({x}px, {y}px)" onpointerdown={hit}>
        <Face size={SIZE} label="" />
      </div>
    </div>
    <p class="quote">{quote}</p>
    {#if phase === 'playing'}
      <button class="btn cta" type="button" {@attach takeFocus} onclick={stop}>{g('games.stop')}</button>
    {:else if phase === 'over'}
      <p class="end" aria-hidden="true">{t('game.catch.end', { score })}</p>
      <ScoreSubmit game="catch" {score} onsaved={() => refresh++} />
      <button class="btn cta" type="button" aria-describedby="catch-how" {@attach takeFocus} onclick={start}>{g('games.replay')}</button>
    {:else}
      <button class="btn cta" type="button" aria-describedby="catch-how" {@attach takeFocus} onclick={start}>{g('games.start')}</button>
    {/if}
    <p class="sr-only" role="status">{phase === 'over' ? t('game.catch.end', { score }) : ''}</p>
  </section>
  <Leaderboard game="catch" {refresh} />
</div>

<style>
  .board { --focus: var(--sun); background: var(--ink); color: var(--white); border-radius: 24px; padding: 18px; display: flex; flex-direction: column; gap: 14px; }
  .top { display: flex; justify-content: space-between; align-items: center; }
  h1 { font-size: 28px; }
  .stats { font-weight: 700; color: var(--sun); font-size: 18px; }
  .arena { position: relative; height: 360px; border-radius: 18px; background: var(--night-2); border: 3px solid var(--on-night); overflow: hidden; touch-action: manipulation; }
  .arena.miss { border-color: var(--red); animation: shake 0.3s; }
  @keyframes shake { 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }
  .how { font-size: 14px; }
  .ball { position: absolute; left: 0; top: 0; cursor: pointer; border-radius: 50%; }
  .quote { min-height: 24px; text-align: center; font-weight: 700; color: var(--sun); }
  .end { text-align: center; }
  .btn.cta { color: var(--ink); }
</style>
