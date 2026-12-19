<script lang="ts">
  import { takeFocus } from '../../lib/focus'
  import { t, fill } from '../../lib/texts'
  import { person } from '../../lib/person'
  import { g, type GuestKey } from '../../i18n/index.svelte'
  import BackHome from '../../components/BackHome.svelte'
  import Face from '../../components/Face.svelte'
  import { siteImage } from '../../lib/site.svelte'

  interface Item { id: number; kind: string; x: number; y: number; size: number; rot: number }

  const STAGE = 300
  const FACE = 220
  const PALETTE: { kind: string; label: GuestKey; emoji?: string }[] = [
    { kind: 'hat', label: 'dressUp.hat', emoji: '🎩' },
    { kind: 'moustache', label: 'dressUp.moustache' },
    { kind: 'scrunchie', label: 'dressUp.scrunchie', emoji: '🎀' },
    { kind: 'glasses', label: 'dressUp.glasses', emoji: '🕶️' },
    { kind: 'crown', label: 'dressUp.crown', emoji: '👑' },
    { kind: 'kiss', label: 'dressUp.kiss', emoji: '💋' },
    { kind: 'flower', label: 'dressUp.flower', emoji: '🌸' },
    { kind: 'party', label: 'dressUp.party', emoji: '🥳' },
  ]
  const byKind = Object.fromEntries(PALETTE.map((p) => [p.kind, p]))

  let items = $state<Item[]>([])
  let selected = $state<number | null>(null)
  let nextId = 1
  let stage: HTMLDivElement | undefined = $state()
  let drag: { id: number; dx: number; dy: number } | null = null

  const current = $derived(items.find((i) => i.id === selected) ?? null)

  function add(kind: string) {
    const item = { id: nextId++, kind, x: STAGE / 2, y: STAGE / 2 - 40, size: 72, rot: 0 }
    items.push(item)
    selected = item.id
  }

  function point(e: PointerEvent) {
    const r = stage!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * STAGE, y: ((e.clientY - r.top) / r.height) * STAGE }
  }

  function grab(e: PointerEvent, item: Item) {
    selected = item.id
    const p = point(e)
    drag = { id: item.id, dx: item.x - p.x, dy: item.y - p.y }
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }

  function move(e: PointerEvent) {
    if (!drag) return
    const item = items.find((i) => i.id === drag!.id)
    if (!item) return
    const p = point(e)
    item.x = Math.min(STAGE, Math.max(0, p.x + drag.dx))
    item.y = Math.min(STAGE, Math.max(0, p.y + drag.dy))
  }

  function nudge(e: KeyboardEvent, item: Item) {
    const step = e.shiftKey ? 20 : 5
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    if (e.key in moves) {
      e.preventDefault()
      item.x = Math.min(STAGE, Math.max(0, item.x + moves[e.key][0]))
      item.y = Math.min(STAGE, Math.max(0, item.y + moves[e.key][1]))
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      remove()
    }
  }

  function shift(dx: number, dy: number) {
    if (!current) return
    current.x = Math.min(STAGE, Math.max(0, current.x + dx))
    current.y = Math.min(STAGE, Math.max(0, current.y + dy))
  }
  function resize(delta: number) {
    if (current) current.size = Math.min(220, Math.max(28, current.size + delta))
  }
  function rotate() {
    if (current) current.rot = (current.rot + 15) % 360
  }
  function remove() {
    items = items.filter((i) => i.id !== selected)
    selected = null
  }

  function cssVar(name: string): string {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  }

  function drawMoustache(ctx: CanvasRenderingContext2D, size: number) {
    ctx.fillStyle = cssVar('--ink')
    ctx.beginPath()
    ctx.moveTo(0, -size * 0.05)
    ctx.bezierCurveTo(-size * 0.2, -size * 0.3, -size * 0.45, -size * 0.1, -size * 0.5, size * 0.12)
    ctx.bezierCurveTo(-size * 0.35, 0, -size * 0.15, size * 0.15, 0, size * 0.05)
    ctx.bezierCurveTo(size * 0.15, size * 0.15, size * 0.35, 0, size * 0.5, size * 0.12)
    ctx.bezierCurveTo(size * 0.45, -size * 0.1, size * 0.2, -size * 0.3, 0, -size * 0.05)
    ctx.fill()
  }

  async function loadImage(src: string): Promise<HTMLImageElement | null> {
    const img = new Image()
    img.src = src
    try {
      await img.decode()
      return img
    } catch {
      return null
    }
  }

  async function download() {
    const scale = 3
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = STAGE * scale
    const ctx = canvas.getContext('2d')!
    ctx.scale(scale, scale)
    ctx.fillStyle = cssVar('--lilac')
    ctx.fillRect(0, 0, STAGE, STAGE)
    const off = (STAGE - FACE) / 2
    const src = siteImage('face')
    ctx.save()
    ctx.beginPath()
    ctx.arc(STAGE / 2, STAGE / 2, FACE / 2, 0, Math.PI * 2)
    ctx.clip()
    const face = src ? await loadImage(src) : null
    if (face) {
      ctx.drawImage(face, off, off, FACE, FACE)
    } else {
      ctx.fillStyle = cssVar('--sun')
      ctx.fillRect(off, off, FACE, FACE)
    }
    ctx.restore()
    for (const item of items) {
      ctx.save()
      ctx.translate(item.x, item.y)
      ctx.rotate((item.rot * Math.PI) / 180)
      if (item.kind === 'moustache') {
        drawMoustache(ctx, item.size)
      } else {
        ctx.font = `${item.size * 0.85}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(byKind[item.kind].emoji ?? '', 0, 0)
      }
      ctx.restore()
    }
    const a = document.createElement('a')
    a.href = canvas.toDataURL('image/png')
    a.download = `${person().name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-') || 'portrait'}-${g('dressUp.fileSuffix')}.png`
    a.click()
  }
</script>

<div class="page">
  <BackHome to="games" label={g('games.corner')} />
  <div class="intro">
    <h1>{t('game.dressUp.title')}</h1>
    <p>{t('game.dressUp.lead')}</p>
  </div>

  <section class="board">
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="stage" bind:this={stage} onpointermove={move} onpointerup={() => (drag = null)} onpointercancel={() => (drag = null)}>
      <div class="face"><Face size={FACE} /></div>
      {#each items as item (item.id)}
        <button
          type="button"
          class="item"
          class:selected={item.id === selected}
          style:left="{(item.x / STAGE) * 100}%"
          style:top="{(item.y / STAGE) * 100}%"
          style:font-size="{(item.size / STAGE) * 100 * 0.85}cqw"
          style:width="{(item.size / STAGE) * 100}cqw"
          style:height="{(item.size / STAGE) * 100}cqw"
          style:transform="translate(-50%, -50%) rotate({item.rot}deg)"
          aria-label={g('dressUp.itemLabel', { label: g(byKind[item.kind].label) })}
          aria-pressed={item.id === selected}
          onpointerdown={(e) => grab(e, item)}
          onkeydown={(e) => nudge(e, item)}
          onfocus={() => (selected = item.id)}
        >
          {#if item.kind === 'moustache'}
            <svg viewBox="-50 -30 100 50" width="100%" height="100%" aria-hidden="true"><path fill="var(--ink)" d="M0 -5 C-20 -30 -45 -10 -50 12 C-35 0 -15 15 0 5 C15 15 35 0 50 12 C45 -10 20 -30 0 -5Z" /></svg>
          {:else}
            <span aria-hidden="true">{byKind[item.kind].emoji}</span>
          {/if}
        </button>
      {/each}
    </div>

    {#if current}
      <div class="tools" role="group" aria-label={g('dressUp.selected', { label: g(byKind[current.kind].label) })}>
        <button class="btn small" type="button" onclick={() => resize(-12)}>{g('dressUp.smaller')}</button>
        <button class="btn small" type="button" onclick={() => resize(12)}>{g('dressUp.bigger')}</button>
        <button class="btn small" type="button" onclick={rotate}>{g('dressUp.rotate')}</button>
        <button class="btn small" type="button" onclick={remove}>{g('dressUp.remove')}</button>
        <button class="btn small" type="button" aria-label={g('dressUp.moveLeft')} title={g('dressUp.moveLeft')} onclick={() => shift(-10, 0)}>←</button>
        <button class="btn small" type="button" aria-label={g('dressUp.moveUp')} title={g('dressUp.moveUp')} onclick={() => shift(0, -10)}>↑</button>
        <button class="btn small" type="button" aria-label={g('dressUp.moveDown')} title={g('dressUp.moveDown')} onclick={() => shift(0, 10)}>↓</button>
        <button class="btn small" type="button" aria-label={g('dressUp.moveRight')} title={g('dressUp.moveRight')} onclick={() => shift(10, 0)}>→</button>
      </div>
    {:else}
      <p class="hint" tabindex="-1" {@attach takeFocus}>{fill(g('dressUp.hint'))}</p>
    {/if}
  </section>

  <section class="card">
    <h2>{g('dressUp.accessories')}</h2>
    <div class="palette">
      {#each PALETTE as p}
        <button type="button" class="pick" onclick={() => add(p.kind)} aria-label={g('dressUp.add', { label: g(p.label) })}>
          {#if p.kind === 'moustache'}
            <svg viewBox="-50 -30 100 50" width="40" height="24" aria-hidden="true"><path fill="var(--ink)" d="M0 -5 C-20 -30 -45 -10 -50 12 C-35 0 -15 15 0 5 C15 15 35 0 50 12 C45 -10 20 -30 0 -5Z" /></svg>
          {:else}
            <span aria-hidden="true">{p.emoji}</span>
          {/if}
          <small>{g(p.label)}</small>
        </button>
      {/each}
    </div>
  </section>

  <div class="actions">
    <button class="btn cta" type="button" onclick={download}>{g('dressUp.download')}</button>
    {#if items.length}<button class="btn" type="button" onclick={() => { items = []; selected = null }}>{g('dressUp.clear')}</button>{/if}
  </div>
</div>

<style>
  .intro { display: flex; flex-direction: column; gap: 8px; }
  h1 { font-size: 44px; }
  h2 { font-size: 19px; }
  .board { --focus: var(--sun); background: var(--ink); border-radius: 24px; padding: 16px; display: flex; flex-direction: column; gap: 12px; }
  .stage { --focus: var(--plum); position: relative; width: 100%; aspect-ratio: 1 / 1; background: var(--lilac); border-radius: 18px; overflow: hidden; touch-action: none; container-type: inline-size; }
  .face { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: none; }
  .face :global(img), .face :global(.placeholder) { width: 73.3cqw !important; height: 73.3cqw !important; }
  .item { position: absolute; display: flex; align-items: center; justify-content: center; background: none; border: 2px dashed transparent; border-radius: 12px; padding: 0; cursor: grab; line-height: 1; touch-action: none; }
  .item.selected { border-color: var(--sun); }
  .item:focus-visible { outline: 3px solid var(--focus, var(--plum)); }
  .tools { display: flex; gap: 8px; flex-wrap: wrap; }
  .tools .btn { flex: 1 1 auto; }
  .hint { color: var(--sun); font-weight: 700; text-align: center; font-size: 14px; }
  .palette { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
  .pick { min-height: 72px; border: 2px solid var(--ink); border-radius: 14px; background: var(--white); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; cursor: pointer; font-family: inherit; color: var(--ink); font-size: 28px; padding: 6px; }
  .pick small { font-size: 11px; font-weight: 700; line-height: 1.1; text-align: center; }
  .pick:hover { background: var(--lilac-2); }
  .actions { display: flex; flex-direction: column; gap: 10px; }
</style>
