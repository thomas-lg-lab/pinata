<script lang="ts">
  import { layoutOf, LOCKED, LAYOUT_PAGES } from '../lib/layout'
  import type { LayoutBlock, LayoutPage } from '../lib/types'
  import { a, type AdminKey } from '../i18n/index.svelte'

  let { lists = $bindable(), onpage }: { lists: Record<LayoutPage, LayoutBlock[]>; onpage?: (page: LayoutPage) => void } = $props()

  function move(page: LayoutPage, i: number, by: number) {
    const list = lists[page]
    const j = i + by
    if (j < 0 || j >= list.length) return
    ;[list[i], list[j]] = [list[j], list[i]]
    onpage?.(page)
  }

  function reset() {
    lists = Object.fromEntries(LAYOUT_PAGES.map((p) => [p, layoutOf(null, p)])) as Record<LayoutPage, LayoutBlock[]>
  }
</script>

<section class="card">
  <h2>{a('blocks.title')}</h2>
  <p class="muted">{a('blocks.help')}</p>
  <div class="pages">
    {#each LAYOUT_PAGES as page}
      <div>
        <h3>{a(`blocks.page.${page}` as AdminKey)}</h3>
        <ol class="list">
          {#each lists[page] as block, i (block.id)}
            {@const locked = LOCKED[page]?.includes(block.id) ?? false}
            <li class="row" class:off={!block.show}>
              <label class="check">
                <input type="checkbox" bind:checked={block.show} disabled={locked} onchange={() => onpage?.(page)} />
                <span>{a(`blocks.${page}.${block.id}` as AdminKey)}</span>
                {#if locked}<span class="lock" role="img" aria-label={a('blocks.locked')} title={a('blocks.locked')}>🔒</span>{/if}
              </label>
              <button type="button" class="icon" aria-label={a('eras.moveUp')} title={a('eras.moveUp')} disabled={i === 0} onclick={() => move(page, i, -1)}>↑</button>
              <button type="button" class="icon" aria-label={a('eras.moveDown')} title={a('eras.moveDown')} disabled={i === lists[page].length - 1} onclick={() => move(page, i, 1)}>↓</button>
            </li>
          {/each}
        </ol>
      </div>
    {/each}
  </div>
  <div><button class="btn small" type="button" onclick={reset}>{a('blocks.reset')}</button></div>
</section>

<style>
  h2 { font-size: 19px; }
  h3 { font-size: 15px; margin: 0 0 8px; }
  .pages { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; }
  .list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .row { display: flex; gap: 6px; align-items: center; }
  .row.off .check span:first-of-type { text-decoration: line-through; color: var(--ink-soft); }
  .check { flex: 1; display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 0 12px; border: 2px solid var(--ink); border-radius: 12px; background: var(--white); cursor: pointer; }
  .check span:first-of-type { flex: 1; line-height: 1.2; padding: 6px 0; }
  .check input { width: 20px; height: 20px; min-height: 0; accent-color: var(--pink); }
  .lock { margin-left: auto; font-size: 14px; }
  .icon { width: 44px; height: 44px; border-radius: 12px; border: 2px solid var(--ink); background: var(--white); color: var(--ink); font: inherit; font-weight: 700; cursor: pointer; }
  .icon:disabled { opacity: 0.35; cursor: default; }
  .icon:hover:not(:disabled) { background: var(--sun); }
</style>
