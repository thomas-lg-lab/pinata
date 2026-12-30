<script lang="ts">
  import { notify } from '../lib/notify.svelte'
  import { t } from '../lib/texts'
  import { pb } from '../lib/pb'
  import { errorMessage } from '../lib/errors'
  import type { Score } from '../lib/types'
  import { a } from '../i18n/index.svelte'

  let game = $state<'bonk' | 'catch'>('bonk')
  let rows = $state<Score[]>([])
  let error = $state('')

  async function load() {
    try {
      rows = await pb.collection('scores').getList<Score>(1, 50, { filter: pb.filter('game = {:game}', { game }), sort: '-score,created' }).then((r) => r.items)
      error = ''
    } catch (err) {
      error = errorMessage(err)
    }
  }
  $effect(() => {
    void game
    void load()
  })

  async function toggle(s: Score) {
    try {
      await pb.collection('scores').update(s.id, { hidden: !s.hidden })
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
    await load()
  }
  async function remove(s: Score) {
    if (!confirm(a('leaderboard.deleteConfirm', { name: s.name }))) return
    try {
      await pb.collection('scores').delete(s.id)
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
    await load()
  }
</script>

<section class="card board">
<h2>{a('nav.leaderboard')}</h2>
<p class="muted">{a('leaderboard.help')}</p>
<div class="chips" role="group" aria-label={a('leaderboard.game')}>
  <button type="button" class="chip" aria-pressed={game === 'bonk'} onclick={() => (game = 'bonk')}>{t('game.bonk.title')}</button>
  <button type="button" class="chip" aria-pressed={game === 'catch'} onclick={() => (game = 'catch')}>{t('game.catch.title')}</button>
</div>
{#if error}<p class="error" role="alert">{error}</p>{/if}
<div>
  {#each rows as s (s.id)}
    <div class={['row', { hidden: s.hidden }]}>
      <span><b>{s.score}</b> · {s.name}</span>
      <span class="acts">
        <button class="btn small" type="button" onclick={() => toggle(s)}>{s.hidden ? a('leaderboard.show') : a('leaderboard.hide')}</button>
        <button class="btn small danger" type="button" onclick={() => remove(s)}>{a('common.delete')}</button>
      </span>
    </div>
  {:else}
    <p class="muted">{a('leaderboard.empty')}</p>
  {/each}
</div>
</section>

<style>
  h2 { font-size: 19px; }
  .board { margin-top: 28px; }
  .chips { display: flex; gap: 8px; }
  .row { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 8px 0; border-bottom: 1px solid var(--lilac); flex-wrap: wrap; }
  .row:last-child { border-bottom: 0; }
  .row.hidden span:first-child { text-decoration: line-through; color: var(--ink-soft); }
  .acts { display: flex; gap: 6px; }
</style>
