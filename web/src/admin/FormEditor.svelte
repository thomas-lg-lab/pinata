<script lang="ts">
  import { moveLabel } from './moveLabel'
  import { newQuestion, withOptions, questionsOf, COMING_ONLY_BLOCKS, type FormProblem } from '../lib/rsvpForm'
  import { config } from '../lib/site.svelte'
  import type { FormItem, QuestionType } from '../lib/types'
  import { a, type Locale } from '../i18n/index.svelte'
  import TrField from './TrField.svelte'

  let { items = $bindable(), others = [], problems = {} }: { items: FormItem[]; others?: Locale[]; problems?: Record<string, FormProblem> } = $props()
  const invalid = (id: string, field: FormProblem) => (problems[id] === field ? { 'aria-invalid': 'true' as const, 'aria-describedby': `question-${id}-error` } : {})

  const TYPES: QuestionType[] = ['text', 'yesno', 'choice']
  const saved = (id: string) => (config() ? questionsOf(config()!).find((q) => q.id === id) : undefined)

  function move(i: number, by: number) {
    const j = i + by
    if (j < 0 || j >= items.length) return
    ;[items[i], items[j]] = [items[j], items[i]]
  }

  function remove(i: number) {
    if (!confirm(a('form.removeConfirm'))) return
    items.splice(i, 1)
  }

  function add() {
    items.push(newQuestion())
  }
</script>

<p class="muted">{a('form.help')}</p>
<ol class="list">
  {#each items as item, i (item.kind === 'block' ? 'b:' + item.id : item.id)}
    <li class="item" class:off={item.kind === 'block' && !item.on} class:question={item.kind === 'question'}>
      <div class="order">
        <button type="button" class="icon-btn" aria-label={moveLabel('Up', item.kind === 'block' ? a(`form.block.${item.id}`) : item.label)} title={a('eras.moveUp')} disabled={i === 0} onclick={() => move(i, -1)}>↑</button>
        <button type="button" class="icon-btn" aria-label={moveLabel('Down', item.kind === 'block' ? a(`form.block.${item.id}`) : item.label)} title={a('eras.moveDown')} disabled={i === items.length - 1} onclick={() => move(i, 1)}>↓</button>
      </div>
      {#if item.kind === 'block'}
        <label class="check">
          <input type="checkbox" bind:checked={item.on} />
          <span class="name">{a(`form.block.${item.id}`)}{#if COMING_ONLY_BLOCKS.includes(item.id)}<small class="tag">{a('form.comingOnlyTag')}</small>{/if}</span>
        </label>
      {:else}
        <div class="q">
          <div class="q-top">
            <select aria-label={a('form.type')} bind:value={item.type}>
              {#each TYPES as type}<option value={type}>{a(`form.type.${type}`)}</option>{/each}
            </select>
            <input id="question-{item.id}-label" type="text" maxlength="160" aria-label={a('form.label')} placeholder={a('form.labelPlaceholder')} {...invalid(item.id, 'label')} bind:value={item.label} />
          </div>
          {#each others as l}<TrField owner={item} key="label" lang={l} maxlength={160} main={item.label} label={a('form.label')} />{/each}
          {#if item.type === 'choice'}
            <label class="field small">{a('form.options')}
              <textarea id="question-{item.id}-options" rows="3" {...invalid(item.id, 'options')} placeholder={a('form.optionsPlaceholder')} value={item.options.join('\n')} oninput={(e) => (items[i] = withOptions(item, e.currentTarget.value.split('\n'), saved(item.id)))}></textarea>
            </label>
            {#each others as l}<TrField owner={item} key="options" lang={l} lines main={item.options.join('\n')} label={a('form.options')} />{/each}
          {/if}
          {#if problems[item.id]}<p class="error" id="question-{item.id}-error">{a(problems[item.id] === 'label' ? 'form.labelMissing' : 'form.optionsMissing')}</p>{/if}
          <label class="inline"><input type="checkbox" bind:checked={item.comingOnly} /> {a('form.comingOnly')}</label>
        </div>
        <button type="button" class="icon-btn" aria-label={a('form.remove')} title={a('form.remove')} onclick={() => remove(i)}>✕</button>
      {/if}
    </li>
  {/each}
</ol>
<div><button class="btn small" type="button" onclick={add}>{a('form.add')}</button></div>

<style>
  .list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
  .item { display: flex; gap: 8px; align-items: flex-start; }
  .item.off .name { text-decoration: line-through; color: var(--ink-soft); }
  .order { display: flex; gap: 4px; flex: none; }
  .check { flex: 1; display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 0 12px; border: 2px solid var(--ink); border-radius: 12px; background: var(--white); cursor: pointer; }
  .name { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; line-height: 1.2; padding: 6px 0; }
  .check input { width: 20px; height: 20px; min-height: 0; accent-color: var(--pink); }
  .tag { font-size: 12px; color: var(--ink-soft); }
  .q { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px; padding: 10px; border: 2px dashed var(--ink); border-radius: 12px; background: var(--sun-soft, var(--lilac-2)); }
  .q-top { display: flex; gap: 8px; flex-wrap: wrap; }
  .q-top select { flex: 0 1 190px; }
  .q-top input { flex: 1 1 200px; width: auto; }
  .small { font-size: 13px; }
  .inline { display: flex; align-items: center; gap: 8px; font-size: 13px; cursor: pointer; }
  .inline input { width: 18px; height: 18px; min-height: 0; accent-color: var(--pink); }
  @media (max-width: 560px) { .item { flex-wrap: wrap; } .q { flex-basis: 100%; order: 3; } }
</style>
