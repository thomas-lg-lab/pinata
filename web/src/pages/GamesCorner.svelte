<script lang="ts">
  import { GAME_PATHS, gamePath } from '../lib/routes'
  import { playableQuiz } from '../lib/quiz'
  import { t } from '../lib/person.svelte'
  import Leaderboard from '../components/Leaderboard.svelte'
  import { href } from '../lib/router.svelte'
  import type { SiteConfig } from '../lib/types'
  import { g } from '../i18n/index.svelte'

  let { c }: { c: SiteConfig } = $props()

  const games = $derived(
    [
      { id: 'tape', title: t('game.tape.title'), text: t('game.tape.text'), tone: 'sun' },
      { id: 'attrape', title: t('game.attrape.title'), text: t('game.attrape.text'), tone: '' },
      { id: 'memory', title: t('game.memory.title'), text: t('game.memory.text'), tone: '' },
      { id: 'quiz', title: t('game.quiz.title'), text: t('game.quiz.text', { n: playableQuiz(c).length }), tone: 'pink' },
      { id: 'habille', title: t('game.habille.title'), text: t('game.habille.text'), tone: 'lilac' },
    ].filter((game) => c.games[game.id as keyof SiteConfig['games']] && (game.id !== 'quiz' || playableQuiz(c).length > 0)),
  )
</script>

<div class="page">
  <div class="intro">
    <h1>{g('games.corner')}</h1>
    <p>{t('games.lead')}</p>
  </div>

  {#if games.length === 0}
    <p class="card">{t('games.paused')}</p>
  {/if}
  <div class="grid">
    {#each games as game}
      <a class="tile {game.tone}" href={href(gamePath(game.id as keyof typeof GAME_PATHS))}>
        <strong>{game.title}</strong>
        <span>{game.text}</span>
      </a>
    {/each}
  </div>

  {#if c.games.tape}<Leaderboard game="tape" />{/if}
</div>

<style>
  .intro { display: flex; flex-direction: column; gap: 8px; }
  h1 { font-size: 44px; }
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .tile { min-height: 128px; border-radius: 18px; border: 2px solid var(--ink); background: var(--white); padding: 14px; text-decoration: none; display: flex; flex-direction: column; justify-content: flex-end; gap: 6px; box-shadow: 3px 3px 0 var(--ink); }
  .tile strong { font-family: var(--display); font-size: 19px; line-height: 1.1; }
  .tile span { font-size: 13px; }
  .tile.sun { background: var(--sun); }
  .tile.pink { background: var(--pink-soft); }
  .tile.lilac { background: var(--lilac); }
</style>
