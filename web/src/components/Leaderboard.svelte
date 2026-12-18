<script lang="ts">
  import { pb } from '../lib/pb'
  import { config } from '../lib/site.svelte'
  import type { Score } from '../lib/types'
  import { t } from '../lib/person.svelte'
  import { g } from '../i18n/index.svelte'

  let { game, refresh = 0 }: { game: 'bonk' | 'catch'; refresh?: number } = $props()
  let scores = $state<Score[]>([])
  let failed = $state(false)
  let loaded = $state(false)

  $effect(() => {
    void refresh
    pb.collection('scores')
      .getList<Score>(1, 5, { filter: pb.filter('game = {:game} && hidden = false', { game }), sort: '-score,created' })
      .then((res) => {
        scores = res.items
        failed = false
      })
      .catch(() => (failed = true))
      .finally(() => (loaded = true))
  })

  const record = $derived(config()?.hostRecord?.[game] ?? null)
</script>

<section class="card">
  <div class="head">
    <h2>{g('leaderboard.title')}</h2>
  </div>
  <div class="record"><span>{t('leaderboard.record')}</span><span>{record ?? g('leaderboard.noRecord')}</span></div>
  {#if failed}
    <p class="muted">{g('leaderboard.unavailable')}</p>
  {:else if !loaded}
    <p class="muted">{g('common.loading')}</p>
  {:else if scores.length === 0}
    <p class="muted">{g('leaderboard.empty')}</p>
  {:else}
    <ol>
      {#each scores as s, i}
        <li><span><strong>{i + 1}.</strong> {s.name}</span><strong>{s.score}</strong></li>
      {/each}
    </ol>
  {/if}
</section>

<style>
  .head { display: flex; justify-content: space-between; align-items: baseline; }
  h2 { font-size: 22px; }
  .record {
    display: flex;
    justify-content: space-between;
    background: var(--sun);
    border: 2px solid var(--ink);
    border-radius: 12px;
    padding: 10px 12px;
    font-weight: 700;
  }
  ol { margin: 0; padding: 0; list-style: none; }
  li { display: flex; justify-content: space-between; padding: 10px 2px; border-bottom: 1px solid var(--lilac); }
  li:last-child { border-bottom: 0; }
</style>
