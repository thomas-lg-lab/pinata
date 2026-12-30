<script lang="ts">
  import { t } from '../../lib/texts'
  import { brandLogo } from '../../lib/brand'
  import BackHome from '../../components/BackHome.svelte'
  import { pb, fileUrl } from '../../lib/pb'
  import { errorMessage } from '../../lib/errors'
  import type { Photo } from '../../lib/types'
  import { g } from '../../i18n/index.svelte'

  interface Card { key: number; pair: number; open: boolean; done: boolean }

  let photos = $state<Photo[]>([])
  let loaded = $state(false)
  let loadError = $state('')
  let picked = $state<Photo[]>([])
  let cards = $state<Card[]>([])
  let moves = $state(0)
  let announcement = $state('')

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
    picked = shuffle(photos).slice(0, 6)
    cards = shuffle(picked.flatMap((_, i) => [{ key: i * 2, pair: i, open: false, done: false }, { key: i * 2 + 1, pair: i, open: false, done: false }]))
    moves = 0
    announcement = ''
  }

  /** A screen reader tells the photos apart by this name alone: a caption another photo also has would pass two photos for a pair. */
  function photoName(pair: number): string {
    const caption = picked[pair].caption.trim()
    const shared = picked.some((p, i) => i !== pair && p.caption.trim() === caption)
    return caption && !shared ? caption : g('memory.photo', { n: pair + 1 })
  }

  function cardName(card: Card, n: number): string {
    if (card.done) return g('memory.found', { n, photo: photoName(card.pair) })
    if (card.open) return g('memory.shown', { n, photo: photoName(card.pair) })
    return g('memory.hidden', { n })
  }

  // A miss stays face up until the next card is turned, so nobody has to memorise two photos against a clock.
  function flip(card: Card) {
    if (card.done) return
    const shown = cards.filter((c) => c.open && !c.done)
    if (shown.length === 2) shown.forEach((c) => (c.open = false))
    if (card.open) return
    card.open = true
    const open = cards.filter((c) => c.open && !c.done)
    if (open.length < 2) {
      announcement = photoName(card.pair)
      return
    }
    moves += 1
    const [first, second] = open
    if (first.pair === second.pair) {
      open.forEach((c) => (c.done = true))
      const pair = g('memory.pair', { photo: photoName(first.pair) })
      announcement = cards.every((c) => c.done) ? `${pair} ${t('game.memory.won', { moves })}` : pair
    } else {
      announcement = g('memory.noPair', { first: photoName(first.pair), second: photoName(second.pair) })
    }
  }

  const won = $derived(cards.length > 0 && cards.every((c) => c.done))
</script>

<div class="page">
  <BackHome to="games" label={g('games.corner')} />
  <h1>{g('memory.title')}</h1>
  {#if loadError}
    <p class="card error" role="alert">{loadError}</p>
  {:else if !loaded}
    <p class="muted">{g('common.loading')}</p>
  {:else if photos.length < 3}
    <p class="card">{g('memory.notEnough')}</p>
  {:else}
    <p>{won ? t('game.memory.won', { moves }) : g('memory.moves', { n: moves })}</p>
    <p class="sr-only" role="status">{announcement}</p>
    <div class="grid">
      {#each cards as card, i (card.key)}
        <button type="button" class={['tile', { open: card.open || card.done }]} onclick={() => flip(card)} aria-label={cardName(card, i + 1)}>
          {#if card.open || card.done}
            <img src={fileUrl(picked[card.pair], picked[card.pair].image, '480x0')} alt="" />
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
