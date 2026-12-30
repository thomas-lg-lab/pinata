<script lang="ts">
  import { frameStep } from '../../lib/frame'
  import { t } from '../../lib/texts'
  import { onDestroy } from 'svelte'
  import Face from '../../components/Face.svelte'
  import GameBoard from './GameBoard.svelte'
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

<GameBoard game="catch" {phase} {score} {quote} onstart={start} onstop={stop} describedby="catch-how">
  {#snippet top()}<span class="stats">{score} · 0:{String(left).padStart(2, '0')}</span>{/snippet}
  <p class="how" id="catch-how">{g('catch.pointerOnly')}</p>
  <!-- A key press would count a catch wherever the head is: pointer only, so hidden from screen readers rather than a control that does nothing. -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class={['arena', { miss: missed }]} bind:this={arena} onpointerdown={miss} aria-hidden="true">
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="ball" style:transform="translate({x}px, {y}px)" onpointerdown={hit}>
      <Face size={SIZE} label="" />
    </div>
  </div>
</GameBoard>

<style>
  .stats { font-weight: 700; color: var(--sun); font-size: 18px; }
  .arena { position: relative; height: 360px; border-radius: 18px; background: var(--night-2); border: 3px solid var(--on-night); overflow: hidden; touch-action: manipulation; }
  .arena.miss { border-color: var(--red); animation: shake 0.3s; }
  @keyframes shake { 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }
  .how { font-size: 14px; }
  .ball { position: absolute; left: 0; top: 0; cursor: pointer; border-radius: 50%; }
</style>
