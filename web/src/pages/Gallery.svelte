<script lang="ts">
  import { takeFocus } from '../lib/focus'
  import { pb, fileUrl, errorMessage } from '../lib/pb'
  import { shrinkImage } from '../lib/image'
  import { t, eras, fill, PARTY_ERA } from '../lib/person.svelte'
  import type { Photo } from '../lib/types'
  import { g } from '../i18n/index.svelte'
  import { config } from '../lib/site.svelte'

  type GalleryPhoto = Pick<Photo, 'id' | 'collectionId' | 'image' | 'year' | 'caption' | 'era'>
  let photos = $state<GalleryPhoto[]>([])
  let loaded = $state(false)
  let loadError = $state('')
  let current = $state<number | null>(null)

  $effect(() => {
    pb.collection('photos')
      .getFullList<GalleryPhoto>({ filter: 'status = "approved"', sort: 'sort,year,created', fields: 'id,collectionId,image,year,caption,era' })
      .then((items) => (photos = items))
      .catch((err) => (loadError = errorMessage(err)))
      .finally(() => (loaded = true))
  })

  const groups = $derived.by(() => {
    const list = eras()
    const known = new Set(list.map((era) => era.id))
    const byEra = list.map((era) => ({ ...era, items: photos.filter((p) => p.era === era.id) })).filter((group) => group.id !== PARTY_ERA || group.items.length)
    const loose = photos.filter((p) => !known.has(p.era))
    if (loose.length) byEra.push({ id: 'more', title: byEra.length ? g('gallery.otherPhotos') : '', years: '', items: loose })
    return byEra
  })
  const ordered = $derived(groups.flatMap((group) => group.items))

  function openPhoto(p: GalleryPhoto) {
    current = ordered.indexOf(p)
  }
  function step(delta: number) {
    if (current === null) return
    current = (current + delta + ordered.length) % ordered.length
  }
  function onKey(e: KeyboardEvent) {
    if (current === null) return
    if (e.key === 'ArrowRight') step(1)
    if (e.key === 'ArrowLeft') step(-1)
  }
  let touchX = 0
  function touchStart(e: TouchEvent) {
    touchX = e.touches[0].clientX
  }
  function touchEnd(e: TouchEvent) {
    const dx = e.changedTouches[0].clientX - touchX
    if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1)
  }

  const MAX_FILES = 10
  let showForm = $state(false)
  let files = $state<{ file: File; url: string }[]>([])
  let by = $state('')
  let year = $state('')
  let caption = $state('')
  let sending = $state(false)
  let done = $state(0)
  let error = $state('')
  let celebrate = $state<{ n: number; thumbs: string[] } | null>(null)
  let sentCount = $state(0)

  function pick(e: Event) {
    const input = e.currentTarget as HTMLInputElement
    const added = [...(input.files ?? [])].map((file) => ({ file, url: URL.createObjectURL(file) }))
    input.value = ''
    error = ''
    const room = MAX_FILES - files.length
    if (added.length > room) error = g('gallery.tooMany')
    for (const extra of added.slice(room)) URL.revokeObjectURL(extra.url)
    files = [...files, ...added.slice(0, Math.max(0, room))]
  }

  function unpick(i: number) {
    URL.revokeObjectURL(files[i].url)
    files = files.filter((_, k) => k !== i)
  }

  async function submit(e: SubmitEvent) {
    e.preventDefault()
    error = ''
    if (!files.length) {
      error = g('gallery.pickPhoto')
      return
    }
    sending = true
    done = 0
    const sent: string[] = []
    let failure = ''
    for (const { file, url } of files) {
      try {
        const data = new FormData()
        data.append('image', await shrinkImage(file))
        data.append('status', 'pending')
        data.append('submittedBy', by)
        data.append('year', year)
        data.append('caption', caption)
        await pb.collection('photos').create(data)
        sent.push(url)
      } catch (err) {
        failure = errorMessage(err)
      }
      done += 1
    }
    sending = false
    const failed = files.filter((f) => !sent.includes(f.url))
    if (sent.length) {
      sentCount = sent.length
      celebrate = { n: sent.length, thumbs: sent.slice(0, 3) }
      setTimeout(() => {
        celebrate = null
        for (const url of sent) URL.revokeObjectURL(url)
      }, 2600)
    }
    files = failed
    if (failed.length) {
      error = sent.length ? g('gallery.partial', { ok: sent.length, ko: failed.length, error: failure }) : failure
    } else {
      caption = ''
      year = ''
      showForm = false
    }
  }

  function goToEra(id: string) {
    const section = document.getElementById(id)
    section?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    section?.focus({ preventScroll: true })
  }
</script>

<svelte:window onkeydown={onKey} />

<div class="page">
  <div class="intro">
    <h1>{t('gallery.title')}</h1>
    <p>{t('gallery.lead')}</p>
  </div>

  {#if photos.length > 0}
    {#if groups.length > 1}<nav aria-label={g('gallery.eras')} class="eras">
      {#each groups as era}<a class="chip" href="#{era.id}" onclick={(e) => { e.preventDefault(); goToEra(era.id) }}>{era.title || era.years || g('gallery.otherPhotos')}</a>{/each}
    </nav>{/if}
  {/if}

  {#if loadError}
    <p class="card error" role="alert">{loadError}</p>
  {:else if loaded && photos.length === 0}
    <p class="card">{t('gallery.empty')}</p>
  {/if}

  {#each photos.length > 0 ? groups : [] as era}
    <section id={era.id} class="era" tabindex="-1">
      {#if era.title}<h2>{era.title} <span>{era.years}</span></h2>{/if}
      {#if era.items.length === 0}<p class="muted">{t('gallery.emptyEra')}</p>{/if}
      <div class="grid">
        {#each era.items as p, i}
          <figure class:wide={i === 0 && era.items.length % 2 === 1}>
            <button type="button" class="thumb" onclick={() => openPhoto(p)} aria-label={g('gallery.enlarge', { label: p.caption || fill(g('gallery.photoOf')) })}>
              <img src={fileUrl(p, p.image, '480x0')} alt={p.caption || fill(g('common.personName'))} loading="lazy" />
            </button>
            <figcaption>{#if p.year}<strong>{p.year}</strong>{p.caption ? ' · ' : ''}{/if}{p.caption}</figcaption>
          </figure>
        {/each}
      </div>
    </section>
  {/each}

  {#if config()?.pages.photoUpload !== false}
  <section class="card night">
    <h2>{g('gallery.submitTitle')}</h2>
    <p>{t('gallery.submitText')}</p>
    <p role="status" class:sr-only={!sentCount || showForm}>{#if sentCount && !showForm}<strong>{g('gallery.receivedN', { n: sentCount })}</strong> {sentCount > 1 ? g('gallery.receivedTextMany') : g('gallery.receivedText')}{/if}</p>
    {#if showForm}
      <form onsubmit={submit} class="send">
        <div class="field">
          <span>{g('gallery.photos')}</span>
          <label class="btn pick" class:disabled={sending || files.length >= MAX_FILES}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3" /><circle cx="9" cy="11" r="2" /><path d="m21 16-5-5-8 8" /></svg>
            {files.length ? g('gallery.addMore') : g('gallery.choose')}
            <input {@attach takeFocus} class="sr-only" type="file" multiple accept="image/jpeg,image/png,image/webp" onchange={pick} disabled={sending || files.length >= MAX_FILES} />
          </label>
        </div>
        {#if files.length}
          <ul class="picked">
            {#each files as f, i (f.url)}
              <li>
                <img src={f.url} alt="" />
                {#if !sending}<button type="button" class="unpick" aria-label={g('gallery.removePhoto')} title={g('gallery.removePhoto')} onclick={() => unpick(i)}>✕</button>{/if}
              </li>
            {/each}
          </ul>
        {/if}
        <label class="field">{g('gallery.by')}<input type="text" maxlength="80" autocomplete="given-name" bind:value={by} /></label>
        <label class="field">{g('gallery.year')}<input type="text" maxlength="10" bind:value={year} /></label>
        <label class="field">{g('gallery.caption')}<input type="text" maxlength="200" bind:value={caption} /></label>
        {#if error}<p class="error-night" role="alert">{error}</p>{/if}
        <button class="btn sun" type="submit" disabled={sending}>{sending ? g('gallery.sendingN', { done: done + 1 > files.length ? files.length : done + 1, n: files.length }) : g('gallery.sendN', { n: Math.max(1, files.length) })}</button>
        {#if sending}<progress max={files.length} value={done}></progress>{/if}
      </form>
    {:else}
      <button class="btn sun" type="button" {@attach takeFocus} onclick={() => { showForm = true; sentCount = 0 }}>{sentCount ? g('gallery.sendMore') : g('gallery.propose')}</button>
    {/if}
  </section>
  {/if}
</div>

{#if celebrate}
  <!-- Only a show: the "received" status in the form's card says the same to screen readers. -->
  <div class="celebrate" aria-hidden="true">
    <div class="burst">
      {#each Array.from({ length: 28 }, (_, k) => k) as k}
        <i style:--a="{(k * 360) / 28}deg" style:--d="{110 + (k % 4) * 30}px" style:--c={['var(--pink)', 'var(--sun)', 'var(--lilac)', 'var(--white)'][k % 4]}></i>
      {/each}
    </div>
    <div class="stack">
      {#each celebrate.thumbs as url, k}
        <img src={url} alt="" style:--r="{[-9, 7, -3][k]}deg" style:--delay="{k * 90}ms" />
      {/each}
      <span class="stamp">{g('gallery.stamp')}</span>
    </div>
    <p class="celebrate-text">{g('gallery.receivedN', { n: celebrate.n })}</p>
  </div>
{/if}

{#if current !== null && ordered[current]}
  {@const p = ordered[current]}
  <!-- showModal() makes the rest of the page inert and closes on Escape; it focuses the first button, the close one. -->
  <dialog class="lightbox" aria-label={g('gallery.lightbox')} {@attach (el) => { el.showModal(); return () => el.close() }} onclose={() => (current = null)} ontouchstart={touchStart} ontouchend={touchEnd}>
    <div class="bar"><button class="close icon-btn" type="button" aria-label={g('gallery.close')} onclick={(e) => e.currentTarget.closest('dialog')?.close()}>✕</button></div>
    <img src={fileUrl(p, p.image, '1200x0')} alt={p.caption || fill(g('common.personName'))} />
    <p aria-live="polite">{#if p.year}<strong>{p.year}</strong>{p.caption ? ' · ' : ''}{/if}{p.caption}</p>
    {#if ordered.length > 1}
      <div class="nav">
        <button class="btn small" type="button" onclick={() => step(-1)}>{g('gallery.previous')}</button>
        <button class="btn small" type="button" onclick={() => step(1)}>{g('gallery.next')}</button>
      </div>
    {/if}
  </dialog>
{/if}

<style>
  .intro { display: flex; flex-direction: column; gap: 8px; }
  h1 { font-size: 44px; }
  .eras { display: flex; gap: 8px; flex-wrap: wrap; }
  .era { display: flex; flex-direction: column; gap: 10px; scroll-margin-top: 16px; }
  .era h2 { font-size: 24px; display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
  .era h2 span { font-family: var(--body); font-weight: 500; font-size: 14px; }
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  figure { margin: 0; display: flex; flex-direction: column; gap: 6px; }
  figure.wide { grid-column: span 2; }
  .thumb { padding: 0; border: 2px solid var(--ink); border-radius: 16px; overflow: hidden; background: var(--lilac-2); cursor: zoom-in; aspect-ratio: 1 / 1; }
  figure.wide .thumb { aspect-ratio: 4 / 3; border-radius: 20px; }
  .thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
  figcaption { font-size: 13px; }
  .send { display: flex; flex-direction: column; gap: 12px; }
  .send .field { color: var(--white); }
  .error-night { color: var(--sun); font-weight: 700; }
  .pick { align-self: flex-start; gap: 8px; cursor: pointer; background: var(--white); color: var(--ink); }
  .pick:has(:focus-visible) { outline: 3px solid var(--focus, var(--plum)); outline-offset: 2px; }
  .pick.disabled { opacity: 0.5; cursor: default; }
  .picked { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(72px, 1fr)); gap: 8px; }
  .picked li { position: relative; aspect-ratio: 1 / 1; }
  .picked img { width: 100%; height: 100%; object-fit: cover; border-radius: 12px; border: 2px solid var(--white); display: block; }
  .unpick { position: absolute; top: -8px; right: -8px; width: 28px; height: 28px; min-height: 0; border-radius: 50%; border: 2px solid var(--ink); background: var(--sun); color: var(--ink); font-weight: 900; font-size: 12px; cursor: pointer; padding: 0; }
  progress { width: 100%; accent-color: var(--sun); }
  .celebrate { position: fixed; inset: 0; z-index: 50; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 22px; background: color-mix(in srgb, var(--ink) 80%, transparent); animation: fade 2.6s ease both; pointer-events: none; }
  .stack { position: relative; width: 170px; height: 170px; }
  .stack img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; border: 8px solid var(--white); border-bottom-width: 26px; border-radius: 6px; box-shadow: 6px 6px 0 var(--ink); transform: rotate(var(--r)); animation: drop 0.55s cubic-bezier(0.2, 1.4, 0.4, 1) var(--delay) both; }
  .stamp { position: absolute; left: 50%; top: 50%; padding: 6px 16px; border: 4px solid var(--pink); border-radius: 12px; color: var(--pink); background: color-mix(in srgb, var(--white) 85%, transparent); font-family: var(--display); font-weight: 900; font-size: 30px; text-transform: uppercase; letter-spacing: 0.06em; white-space: nowrap; transform: translate(-50%, -50%) rotate(-14deg); animation: stamp 0.4s cubic-bezier(0.3, 1.6, 0.5, 1) 0.5s both; }
  .celebrate-text { color: var(--white); font-family: var(--display); font-weight: 800; font-size: 26px; text-align: center; animation: rise 0.4s ease 0.75s both; }
  .burst { position: absolute; left: 50%; top: 50%; }
  .burst i { position: absolute; width: 10px; height: 14px; border-radius: 3px; background: var(--c); transform: rotate(var(--a)) translateY(0); opacity: 0; animation: burst 1.1s ease-out 0.55s both; }
  @keyframes drop { from { transform: translateY(-120vh) rotate(calc(var(--r) * 4)); } to { transform: translateY(0) rotate(var(--r)); } }
  @keyframes stamp { from { opacity: 0; transform: translate(-50%, -50%) rotate(-14deg) scale(2.6); } to { opacity: 1; transform: translate(-50%, -50%) rotate(-14deg) scale(1); } }
  @keyframes rise { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: none; } }
  @keyframes burst { 0% { opacity: 1; transform: rotate(var(--a)) translateY(0); } 100% { opacity: 0; transform: rotate(var(--a)) translateY(calc(var(--d) * -1)) rotate(200deg); } }
  @keyframes fade { 0%, 85% { opacity: 1; } 100% { opacity: 0; } }
  @media (prefers-reduced-motion: reduce) {
    .stack img, .stamp, .celebrate-text, .burst i { animation: none; }
    .burst { display: none; }
  }
  .lightbox { --focus: var(--sun); position: fixed; inset: 0; width: auto; height: auto; max-width: none; max-height: none; margin: 0; border: 0; z-index: 40; background: rgba(27, 16, 51, 0.95); color: var(--white); display: flex; flex-direction: column; align-items: center; justify-content: safe center; overflow-y: auto; gap: 14px; padding: 20px; }
  .lightbox::backdrop { background: transparent; }
  .lightbox img { max-width: 100%; max-height: 72vh; border-radius: 16px; border: 3px solid var(--white); }
  .lightbox p { text-align: center; }
  /* The viewer scrolls on a short screen and Close must stay in reach without covering the photo: in portrait it sits on an opaque bar the photo scrolls under, in landscape in a side margin of its own. */
  .bar { position: sticky; top: -20px; z-index: 1; flex: none; align-self: stretch; display: flex; justify-content: flex-end; margin: -20px -20px 0; padding: 20px 20px 6px; background: rgb(27, 16, 51); }
  @media (orientation: landscape) {
    .lightbox { padding-inline: 76px; }
    .bar { display: contents; }
    .close { position: sticky; top: 16px; z-index: 1; align-self: flex-end; flex: none; margin-right: -60px; margin-bottom: -58px; }
  }
  .nav { display: flex; gap: 10px; }
</style>
