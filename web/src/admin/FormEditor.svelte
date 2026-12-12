<script lang="ts">
  import { newQuestion, COMING_ONLY_BLOCKS } from '../lib/rsvpForm'
  import type { FormItem, QuestionType } from '../lib/types'
  import { a } from '../i18n/index.svelte'

  let { items = $bindable() }: { items: FormItem[] } = $props()

  const TYPES: QuestionType[] = ['text', 'yesno', 'choice']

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
        <button type="button" class="icon" aria-label={a('eras.moveUp')} title={a('eras.moveUp')} disabled={i === 0} onclick={() => move(i, -1)}>↑</button>
        <button type="button" class="icon" aria-label={a('eras.moveDown')} title={a('eras.moveDown')} disabled={i === items.length - 1} onclick={() => move(i, 1)}>↓</button>
      </div>
      {#if item.kind === 'block'}
        <label class="check">
          <input type="checkbox" bind:checked={item.on} />
          <span>{a(`form.block.${item.id}`)}</span>
          {#if COMING_ONLY_BLOCKS.includes(item.id)}<span class="tag">{a('form.comingOnlyTag')}</span>{/if}
        </label>
      {:else}
        <div class="q">
          <div class="q-top">
            <select aria-label={a('form.type')} bind:value={item.type}>
              {#each TYPES as type}<option value={type}>{a(`form.type.${type}`)}</option>{/each}
            </select>
            <input type="text" maxlength="160" aria-label={a('form.label')} placeholder={a('form.labelPlaceholder')} bind:value={item.label} />
          </div>
          {#if item.type === 'choice'}
            <label class="field small">{a('form.options')}
              <textarea rows="3" placeholder={a('form.optionsPlaceholder')} value={item.options.join('\n')} oninput={(e) => (item.options = e.currentTarget.value.split('\n'))}></textarea>
            </label>
          {/if}
          <label class="inline"><input type="checkbox" bind:checked={item.comingOnly} /> {a('form.comingOnly')}</label>
        </div>
        <button type="button" class="icon" aria-label={a('form.remove')} title={a('form.remove')} onclick={() => remove(i)}>✕</button>
      {/if}
    </li>
  {/each}
</ol>
<div><button class="btn small" type="button" onclick={add}>{a('form.add')}</button></div>

<style>
  .list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
  .item { display: flex; gap: 8px; align-items: flex-start; }
  .item.off .check span:first-of-type { text-decoration: line-through; color: var(--ink-soft); }
  .order { display: flex; gap: 4px; flex: none; }
  .check { flex: 1; display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 0 12px; border: 2px solid var(--ink); border-radius: 12px; background: var(--white); cursor: pointer; }
  .check span:first-of-type { flex: 1; line-height: 1.2; padding: 6px 0; }
  .check input { width: 20px; height: 20px; min-height: 0; accent-color: var(--pink); }
  .tag { font-size: 12px; color: var(--ink-soft); }
  .q { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px; padding: 10px; border: 2px dashed var(--ink); border-radius: 12px; background: var(--sun-soft, var(--lilac-2)); }
  .q-top { display: flex; gap: 8px; flex-wrap: wrap; }
  .q-top select { flex: 0 1 190px; }
  .q-top input { flex: 1 1 200px; width: auto; }
  .small { font-size: 13px; }
  .inline { display: flex; align-items: center; gap: 8px; font-size: 13px; cursor: pointer; }
  .inline input { width: 18px; height: 18px; min-height: 0; accent-color: var(--pink); }
  .icon { width: 44px; height: 44px; flex: none; border-radius: 12px; border: 2px solid var(--ink); background: var(--white); color: var(--ink); font: inherit; font-weight: 700; cursor: pointer; }
  .icon:disabled { opacity: 0.35; cursor: default; }
  .icon:hover:not(:disabled) { background: var(--sun); }
  @media (max-width: 560px) { .item { flex-wrap: wrap; } .q { flex-basis: 100%; order: 3; } }
</style>
