<script lang="ts">
  import { saveFrom } from '../lib/save'
  import { notify, notice } from '../lib/notify.svelte'
  import { t, fill } from '../lib/person.svelte'
  import ScoreModeration from './ScoreModeration.svelte'
  import { guardUnsaved } from '../lib/unsaved.svelte'
  import { config, saveConfig } from '../lib/site.svelte'
  import { ownedKeys } from '../lib/configMerge'
  import { cleanQuiz } from '../lib/quiz'
  import { errorMessage } from '../lib/pb'
  import type { SiteConfig } from '../lib/types'
  import { a, uiLang, type AdminKey, type Locale } from '../i18n/index.svelte'
  import TrField from './TrField.svelte'
  import { mergeTr } from '../lib/translate'

  type Draft = Pick<SiteConfig, 'games' | 'hostRecord' | 'quiz' | 'jokes'>
  const start: SiteConfig = $state.snapshot(config()!)
  let draft = $state<Draft>({ games: start.games, hostRecord: start.hostRecord, quiz: start.quiz, jokes: start.jokes })
  let quotesText = $state(start.quotes.join('\n'))
  const others = $derived(config()!.langs.filter((l) => l !== config()!.lang))
  /** Quote translations line up with the main quotes by line, as one text per language. */
  let quotesTr = $state<{ tr: Partial<Record<Locale, { quotes?: string[] }>> }>({ tr: Object.fromEntries(Object.entries(start.tr).map(([l, t]) => [l, { quotes: t?.quotes ?? [] }])) })
  let saving = $state(false)
  let error = $state('')

  const snapshot = () => JSON.stringify({ draft: $state.snapshot(draft), quotesText, quotesTr: $state.snapshot(quotesTr) })
  let baseline = snapshot()
  guardUnsaved(() => snapshot() !== baseline)

  async function save() {
    saving = true
    error = ''
    try {
      const lines = quotesText.split('\n').map((s) => s.trim())
      const kept = lines.flatMap((s, i) => (s ? [i] : []))
      const quotes = kept.map((i) => lines[i])
      const trQuotes = Object.fromEntries(
        Object.entries($state.snapshot(quotesTr).tr).map(([l, t]) => [l, { quotes: kept.map((i) => (t?.quotes?.[i] ?? '').trim()) }]),
      )
      const mine = $state.snapshot(draft)
      mine.quiz = cleanQuiz(mine.quiz)
      draft.quiz = mine.quiz
      quotesText = quotes.join('\n')
      quotesTr.tr = trQuotes
      baseline = await saveFrom(snapshot(), () => saveConfig([...ownedKeys(mine), 'quotes'], (fresh) => ({ ...mine, quotes, tr: mergeTr(fresh.tr, trQuotes, ['quotes']) }), ['quotes']))
      notify(a('common.saved'))
    } catch (err) {
      error = errorMessage(err)
      notify(error, 'error')
    } finally {
      saving = false
    }
  }

  const GAMES = ['bonk', 'catch', 'memory', 'quiz', 'dressUp'] as const
  const fillUi = (key: AdminKey, extra: Record<string, string> = {}) => fill(a(key), extra, undefined, uiLang())
</script>

<div class="head">
  <h1>{a('nav.games')}</h1>
  <button class="btn sun" type="button" onclick={save} disabled={saving}>{saving ? a('common.saving') : notice.flash ? a('common.savedShort') : a('common.save')}</button>
</div>
{#if error}<p class="error" role="alert">{error}</p>{/if}

<section class="card">
  <h2>{fillUi('contents.games')}</h2>
  <p class="muted">{a('contents.gamesHelp')}</p>
  {#each GAMES as game (game)}
    {@const on = draft.games[game]}
    <div class="game" class:off={!on}>
      <label class="game-head">
        <span class="game-name">{t(`game.${game}.title`)}</span>
        <span class="state">{on ? a('contents.gameOn') : a('contents.gameOff')}</span>
        <input class="switch" type="checkbox" role="switch" bind:checked={draft.games[game]} />
      </label>
      {#if on}
        <div class="game-body">
          {#if game === 'bonk' || game === 'catch'}
            <label class="field">{fillUi('contents.hostRecord', { game: t(`game.${game}.title`) })}<input type="number" min="0" bind:value={draft.hostRecord[game]} /></label>
            {#if game === 'bonk' || !draft.games.bonk}
              <label class="field">{fillUi('contents.quotes')} <span class="muted">{fillUi('contents.quotesHint')} {a('contents.quotesShared')}</span><textarea rows="5" bind:value={quotesText}></textarea></label>
              {#each others as l}<TrField owner={quotesTr} key="quotes" lang={l} lines main={quotesText} label={fillUi('contents.quotes')} />{/each}
            {/if}
          {:else if game === 'memory'}
            <p class="muted">{a('contents.memoryHint')}</p>
          {:else if game === 'dressUp'}
            <p class="muted">{a('contents.dressUpHint')}</p>
          {:else if game === 'quiz'}
            {#if draft.quiz.length}<p class="muted">{a('contents.correctHint')}</p>{/if}
            {#each draft.quiz as q, qi}
              <fieldset class="q">
                <legend>{a('contents.questionN', { n: qi + 1 })}</legend>
                <button type="button" class="icon-btn q-delete" aria-label={a('contents.deleteQuestion')} title={a('contents.deleteQuestion')} onclick={() => draft.quiz.splice(qi, 1)}>✕</button>
                <input type="text" aria-label={a('contents.question')} bind:value={q.q} />
                {#each others as l}<TrField owner={q} key="q" lang={l} main={q.q} label={a('contents.question')} />{/each}
                {#each q.answers as _, ai}
                  <div class="line">
                    <input type="radio" class="correct" name="correct-{qi}" aria-label={a('contents.correctIs', { n: ai + 1 })} title={a('contents.correct')} checked={q.correct === ai} onchange={() => (q.correct = ai)} />
                    <input type="text" aria-label={a('contents.answerN', { n: ai + 1 })} bind:value={q.answers[ai]} />
                    {#if q.answers.length > 2}<button type="button" class="icon-btn" aria-label={a('contents.removeAnswer', { n: ai + 1 })} title={a('contents.removeAnswer', { n: ai + 1 })} onclick={() => { q.answers.splice(ai, 1); for (const t of Object.values(q.tr ?? {})) t?.answers?.splice(ai, 1); if (ai < q.correct) q.correct--; else if (ai === q.correct) q.correct = 0 }}>✕</button>{/if}
                  </div>
                  {#each others as l}<div class="line tr-answer"><TrField owner={q} key="answers" index={ai} lang={l} main={q.answers[ai]} label={a('contents.answerN', { n: ai + 1 })} /></div>{/each}
                {/each}
                <div><button class="btn small" type="button" onclick={() => q.answers.push('')}>{a('contents.addAnswer')}</button></div>
              </fieldset>
            {/each}
            <div><button class="btn small" type="button" onclick={() => draft.quiz.push({ q: '', answers: ['', '', ''], correct: 0 })}>{a('contents.addQuestion')}</button></div>
          {/if}
        </div>
      {:else}
        <p class="kept">{a('contents.gameKept')}</p>
      {/if}
    </div>
  {/each}
</section>

<section class="card">
  <h2>{a('contents.jokes')}</h2>
  <label class="check"><input type="checkbox" bind:checked={draft.jokes.headRain} /> {fillUi('contents.headRain')}</label>
</section>

<button class="btn sun" type="button" onclick={save} disabled={saving}>{saving ? a('common.saving') : notice.flash ? a('common.savedShort') : a('common.save')}</button>

<ScoreModeration />

<style>
  .head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; position: sticky; top: 0; background: var(--ground); padding: 8px 0; z-index: 2; }
  h1 { font-size: 36px; }
  h2 { font-size: 19px; }
  .line { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  .tr-answer { padding-left: 32px; }
  .tr-answer :global(.tr) { flex: 1; }
  .line input[type='text'] { flex: 1 1 200px; width: auto; }
  .q { border: 2px dashed var(--lilac-3); border-radius: 14px; padding: 16px 12px 12px; display: flex; flex-direction: column; gap: 8px; margin: 14px 0 8px; }
  .q { position: relative; }
  .q legend { font-weight: 700; padding: 0 6px; }
  .q-delete { position: absolute; top: -24px; right: 12px; }
  .line { flex-wrap: nowrap; }
  .line input[type='text'] { min-width: 0; }
  .correct { width: 22px; height: 22px; flex: none; margin: 0 4px; accent-color: var(--pink); cursor: pointer; }
  .game { border: 2px solid var(--ink); border-radius: 16px; background: var(--white); overflow: hidden; }
  .game.off { border-style: dashed; background: transparent; }
  .game-head { display: flex; align-items: center; gap: 10px; min-height: 56px; padding: 8px 14px; cursor: pointer; }
  .game:not(.off) .game-head { background: var(--sun-soft, var(--lilac-2)); border-bottom: 2px solid var(--ink); }
  .game-name { font-weight: 800; flex: 1; }
  .state { font-size: 13px; color: var(--ink-soft); }
  .switch { appearance: none; flex: none; width: 48px; height: 28px; min-height: 0; padding: 0; border: 2px solid var(--ink); border-radius: 999px; background: var(--white); position: relative; cursor: pointer; transition: background 0.15s; }
  .switch::after { content: ''; position: absolute; top: 2px; left: 2px; width: 20px; height: 20px; border-radius: 50%; background: var(--white); border: 2px solid var(--ink); box-sizing: border-box; transition: transform 0.15s; }
  .switch:checked { background: var(--pink); }
  .switch:checked::after { transform: translateX(20px); }
  .switch:focus-visible { outline: 3px solid var(--sun); outline-offset: 2px; }
  .game-body { padding: 14px; display: flex; flex-direction: column; gap: 10px; }
  .kept { margin: 0; padding: 0 14px 12px; font-size: 13px; color: var(--ink-soft); }
  @media (prefers-reduced-motion: reduce) { .switch, .switch::after { transition: none; } }
</style>
