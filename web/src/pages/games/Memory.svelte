<script lang="ts">
  import { t, fill, brandLogo } from '../../lib/person.svelte'
  import BackHome from '../../components/BackHome.svelte'
  import { pb, fileUrl, errorMessage } from '../../lib/pb'
  import type { Photo } from '../../lib/types'
  import { g } from '../../i18n/index.svelte'

  interface Card { key: number; photo: Photo; open: boolean; done: boolean }

  let photos = $state<Photo[]>([])
  let loaded = $state(false)
  let loadError = $state('')
  let cards = $state<Card[]>([])
  let moves = $state(0)
  let lock = false

  $effect(() => {
    pb.collection('photos')
      .getFullList<Photo>({ filter: 'status = "approved"' })
      .then((items) => {
        photos = items
        deal()
      })
      .catch((err) => (loadError = errorMessage(err)))
      .finally(() => (loaded = true))
  })

  function shuffle<T>(list: T[]): T[] {
    const a = [...list]
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[a[i], a[j]] = [a[j], a[i]]
    }
    return a
  }

  function deal() {
    const picked = shuffle(photos).slice(0, 6)
    cards = shuffle(picked.flatMap((p, i) => [{ key: i * 2, photo: p, open: false, done: false }, { key: i * 2 + 1, photo: p, open: false, done: false }]))
    moves = 0
  }

  function flip(card: Card) {
    if (lock || card.open || card.done) return
    card.open = true
    const open = cards.filter((c) => c.open && !c.done)
    if (open.length < 2) return
    moves += 1
    if (open[0].photo.id === open[1].photo.id) {
      open.forEach((c) => (c.done = true))
    } else {
      lock = true
      setTimeout(() => {
        open.forEach((c) => (c.open = false))
        lock = false
      }, 800)
    }
  }

  const won = $derived(cards.length > 0 && cards.every((c) => c.done))
</script>

<div class="page">
  <BackHome to="games" label={g('games.corner')} />
  <h1>{g('memory.title')}</h1>
  {#if loadError}
    <p class="card error" role="alert">{loadError}</p>
  {:else if loaded && photos.length < 3}
    <p class="card">{g('memory.notEnough')}</p>
  {:else}
    <p aria-live="polite">{won ? t('game.memory.won', { moves }) : g('memory.moves', { n: moves })}</p>
    <div class="grid">
      {#each cards as card (card.key)}
        <button type="button" class="tile" class:open={card.open || card.done} onclick={() => flip(card)} aria-label={card.open || card.done ? card.photo.caption || fill(g('common.personName')) : g('memory.hidden')}>
          {#if card.open || card.done}
            <img src={fileUrl(card.photo, card.photo.image, '480x0')} alt="" />
          {:else}
            <span class="back" data-logo={brandLogo()}></span>
          {/if}
        </button>
      {/each}
    </div>
    <button class="btn cta" type="button" onclick={deal}>{g('memory.newGame')}</button>
  {/if}
</div>

<style>
  h1 { font-size: 44px; }
  .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
  .tile { aspect-ratio: 3 / 4; border-radius: 14px; border: 2px solid var(--ink); background: var(--pink); cursor: pointer; padding: 0; overflow: hidden; display: flex; align-items: center; justify-content: center; font-family: var(--display); font-weight: 800; font-size: 22px; color: var(--ink); }
  /* Safari before 17.4 drops the silent form, so it keeps the first one. */
  .back::before { content: attr(data-logo); content: attr(data-logo) / ''; }
  .tile.open { background: var(--white); }
  .tile img { width: 100%; height: 100%; object-fit: cover; }
</style>
