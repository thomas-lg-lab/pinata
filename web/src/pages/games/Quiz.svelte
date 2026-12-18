<script lang="ts">
  import { takeFocus } from '../../lib/focus'
  import { playableQuiz } from '../../lib/quiz'
  import { t } from '../../lib/person.svelte'
  import BackHome from '../../components/BackHome.svelte'
  import type { SiteConfig } from '../../lib/types'
  import { g } from '../../i18n/index.svelte'

  let { c }: { c: SiteConfig } = $props()

  let index = $state(0)
  let picked = $state<number | null>(null)
  let good = $state(0)
  const questions = $derived(playableQuiz(c))
  const q = $derived(questions[index])
  const finished = $derived(index >= questions.length)

  function answer(i: number) {
    if (picked !== null) return
    picked = i
    if (i === q.correct) good += 1
  }
  function next() {
    picked = null
    index += 1
  }
  function restart() {
    index = 0
    good = 0
    picked = null
  }
  const verdict = $derived(
    good === questions.length ? t('game.quiz.perfect') : good >= questions.length / 2 ? t('game.quiz.good') : t('game.quiz.bad'),
  )
</script>

<div class="page">
  <BackHome to="games" label={g('games.corner')} />
  <h1>{t('game.quiz.title')}</h1>
  {#if questions.length === 0}
    <p class="card">{g('quiz.empty')}</p>
  {:else if finished}
    <section class="card sun">
      <p class="big">{good} / {questions.length}</p>
      <p>{verdict}</p>
      <button class="btn" type="button" {@attach takeFocus} onclick={restart}>{g('quiz.restart')}</button>
    </section>
  {:else}
    <p class="muted">{g('quiz.progress', { n: index + 1, total: questions.length })}</p>
    <section class="card">
      {#key index}<h2 tabindex="-1" {@attach takeFocus}>{q.q}</h2>{/key}
      <div class="answers">
        {#each q.answers as a, i}
          <button type="button" class="btn answer" class:right={picked !== null && i === q.correct} class:wrong={picked === i && i !== q.correct} onclick={() => answer(i)} disabled={picked !== null && picked !== i && i !== q.correct}>{a}</button>
        {/each}
      </div>
      <p role="status" class:sr-only={picked === null}>{#if picked !== null}<strong>{picked === q.correct ? g('quiz.right') : g('quiz.wrong')}</strong>{/if}</p>
      {#if picked !== null}
        <button class="btn cta" type="button" {@attach takeFocus} onclick={next}>{index + 1 < questions.length ? g('quiz.next') : g('quiz.seeScore')}</button>
      {/if}
    </section>
  {/if}
</div>

<style>
  h1 { font-size: 40px; }
  h2 { font-size: 22px; }
  .answers { display: flex; flex-direction: column; gap: 10px; margin-top: 6px; }
  .answer { justify-content: flex-start; text-align: left; min-height: 56px; }
  .answer.right { background: var(--sun); }
  .answer.wrong { background: var(--lilac-3); text-decoration: line-through; }
  .answer:disabled { opacity: 0.5; cursor: default; }
</style>
