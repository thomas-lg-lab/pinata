<script lang="ts">
  import { layoutOf, LOCKED, LAYOUT_PAGES, playableGames } from '../lib/layout'
  import { config } from '../lib/site.svelte'
  import { href } from '../lib/router.svelte'
  import { t } from '../lib/person.svelte'
  import type { LayoutBlock, LayoutPage, SiteConfig } from '../lib/types'
  import { a, type AdminKey } from '../i18n/index.svelte'

  let {
    lists = $bindable(),
    pages = $bindable(),
    onshow,
  }: { lists: Record<LayoutPage, LayoutBlock[]>; pages: SiteConfig['pages']; onshow?: (path: string) => void } = $props()

  const PATH: Record<LayoutPage, string> = { home: '', infos: 'info' }
  const games = $derived(config() ? playableGames(config()!).length : 0)
  const tapeOn = $derived(!!config()?.games.tape)

  function move(page: LayoutPage, i: number, by: number) {
    const list = lists[page]
    const j = i + by
    if (j < 0 || j >= list.length) return
    ;[list[i], list[j]] = [list[j], list[i]]
    onshow?.(PATH[page])
  }

  function reset() {
    lists = Object.fromEntries(LAYOUT_PAGES.map((p) => [p, layoutOf(null, p)])) as Record<LayoutPage, LayoutBlock[]>
  }
</script>

<section class="card">
  <h2>{a('guestView.title')}</h2>
  <p class="muted">{a('guestView.help')}</p>

  <h3>{a('guestView.pages')}</h3>
  <ul class="list">
    <li class="row">
      <label class="toggle">
        <input class="switch" type="checkbox" role="switch" bind:checked={pages.gallery} onchange={() => onshow?.(pages.gallery ? 'gallery' : '')} />
        <span class="name">{a('guestView.gallery')}<small>{pages.gallery ? a('guestView.galleryOn') : a('guestView.galleryOff')}</small></span>
      </label>
    </li>
    <li class="row sub" class:off={!pages.gallery}>
      <label class="toggle">
        <input class="switch" type="checkbox" role="switch" bind:checked={pages.photoUpload} disabled={!pages.gallery} onchange={() => onshow?.('gallery')} />
        <span class="name">{a('guestView.photoUpload')}<small>{!pages.gallery ? a('guestView.photoUploadNoGallery') : pages.photoUpload ? a('guestView.photoUploadOn') : a('guestView.photoUploadOff')}</small></span>
      </label>
    </li>
    <li class="row">
      <div class="toggle static">
        <span class="name">{a('guestView.games')}<small>{games ? a('guestView.gamesOn', { n: games }) : a('guestView.gamesNone')}</small></span>
        <a class="btn small" href={href('backstage/games')}>{a('guestView.gamesLink')}</a>
      </div>
    </li>
  </ul>

  {#each LAYOUT_PAGES as page}
    <h3>{a(`guestView.blocks.${page}` as AdminKey)}</h3>
    <ol class="list">
      {#each lists[page] as block, i (block.id)}
        {@const locked = LOCKED[page]?.includes(block.id) ?? false}
        {@const waiting = page === 'home' && block.id === 'game' && !tapeOn}
        <li class="row" class:off={!block.show}>
          <label class="toggle">
            <input class="switch" type="checkbox" role="switch" bind:checked={block.show} disabled={locked} onchange={() => onshow?.(PATH[page])} />
            <span class="name">
              {a(`blocks.${page}.${block.id}` as AdminKey)}
              {#if locked}<small>{a('blocks.locked')}</small>
              {:else if waiting}<small class="warn">{a('guestView.gameNeedsTape', { game: t('game.tape.title') })}</small>{/if}
            </span>
          </label>
          <button type="button" class="icon" aria-label={a('eras.moveUp')} title={a('eras.moveUp')} disabled={i === 0} onclick={() => move(page, i, -1)}>↑</button>
          <button type="button" class="icon" aria-label={a('eras.moveDown')} title={a('eras.moveDown')} disabled={i === lists[page].length - 1} onclick={() => move(page, i, 1)}>↓</button>
        </li>
      {/each}
    </ol>
  {/each}
  <div><button class="btn small" type="button" onclick={reset}>{a('blocks.reset')}</button></div>
</section>

<style>
  h2 { font-size: 19px; }
  h3 { font-size: 15px; margin: 8px 0 0; }
  .list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .row { display: flex; gap: 6px; align-items: center; }
  .row.sub { margin-left: 28px; }
  .toggle { flex: 1; display: flex; align-items: center; gap: 12px; min-height: 52px; padding: 6px 12px; border: 2px solid var(--ink); border-radius: 12px; background: var(--white); cursor: pointer; }
  .toggle.static { cursor: default; }
  .row.off .toggle { border-style: dashed; background: transparent; }
  .row.off .name { color: var(--ink-soft); }
  .name { flex: 1; display: flex; flex-direction: column; gap: 2px; line-height: 1.2; font-weight: 600; }
  .name small { font-weight: 400; font-size: 13px; color: var(--ink-soft); }
  .name small.warn { color: var(--plum); }
  .icon { width: 44px; height: 44px; flex: none; border-radius: 12px; border: 2px solid var(--ink); background: var(--white); color: var(--ink); font: inherit; font-weight: 700; cursor: pointer; }
  .icon:disabled { opacity: 0.35; cursor: default; }
  .icon:hover:not(:disabled) { background: var(--sun); }
  .switch { appearance: none; flex: none; width: 48px; height: 28px; min-height: 0; padding: 0; border: 2px solid var(--ink); border-radius: 999px; background: var(--white); position: relative; cursor: pointer; transition: background 0.15s; }
  .switch::after { content: ''; position: absolute; top: 2px; left: 2px; width: 20px; height: 20px; border-radius: 50%; background: var(--white); border: 2px solid var(--ink); box-sizing: border-box; transition: transform 0.15s; }
  .switch:checked { background: var(--pink); }
  .switch:checked::after { transform: translateX(20px); }
  .switch:disabled { opacity: 0.4; cursor: default; }
  .switch:focus-visible { outline: 3px solid var(--sun); outline-offset: 2px; }
</style>
