<script lang="ts">
  import { onDestroy } from 'svelte'
  import { g } from '../i18n/index.svelte'

  let { date, label }: { date: string; label: string } = $props()
  let now = $state(Date.now())
  const timer = setInterval(() => (now = Date.now()), 1000)
  onDestroy(() => clearInterval(timer))

  const target = $derived(date ? new Date(date).getTime() : NaN)
  const over = $derived(!Number.isNaN(target) && now - target > 86400000)
  const parts = $derived.by(() => {
    if (Number.isNaN(target)) return null
    const left = Math.max(0, target - now)
    return {
      days: Math.floor(left / 86400000),
      hours: Math.floor(left / 3600000) % 24,
      minutes: Math.floor(left / 60000) % 60,
      seconds: Math.floor(left / 1000) % 60,
      done: left === 0,
    }
  })
  const cells = $derived(
    parts
      ? [
          [parts.days, g('countdown.days', { n: parts.days })],
          [parts.hours, g('countdown.hours', { n: parts.hours })],
          [parts.minutes, g('countdown.minutes', { n: parts.minutes })],
          [parts.seconds, g('countdown.seconds', { n: parts.seconds })],
        ]
      : [['??', g('countdown.days')], ['??', g('countdown.hours')], ['??', g('countdown.minutes')], ['??', g('countdown.seconds')]],
  )
</script>

{#if !over}
<section aria-label={g('countdown.label')}>
  <p class="title">{parts?.done ? g('countdown.today') : g('countdown.before')}</p>
  <div class="grid" aria-live="off">
    {#each cells as [value, unit]}
      <div><div class="num">{value}</div><div class="unit">{unit}</div></div>
    {/each}
  </div>
  <p class="sub">{g('countdown.until', { label })}</p>
</section>
{/if}

<style>
  section {
    background: var(--ink);
    color: var(--white);
    border-radius: 24px;
    padding: 20px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .title { font-weight: 700; font-size: 14px; color: var(--sun); }
  .grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; text-align: center; }
  .num { font-family: var(--display); font-weight: 800; font-size: 34px; font-variant-numeric: tabular-nums; }
  .unit { font-size: 12px; }
  .sub { font-size: 13px; color: var(--on-night); }
</style>
