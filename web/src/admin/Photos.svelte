<script lang="ts">
  import { notify } from '../lib/notify.svelte'
  import { pb, fileUrl } from '../lib/pb'
  import { errorMessage } from '../lib/errors'
  import { shrinkImage } from '../lib/image'
  import { eras, eraForYear, groupByEra, PARTY_ERA } from '../lib/eras'
  import Eras from './Eras.svelte'
  import type { Photo } from '../lib/types'
  import { a, defaultLang } from '../i18n/index.svelte'

  let { onpending }: { onpending?: (count: number) => void } = $props()
  let photos = $state<Photo[]>([])
  let error = $state('')
  let loadError = $state('')
  let uploading = $state(0)
  let failed = $state<string[]>([])
  let era = $state<string>(eras(undefined, defaultLang())[0]?.id ?? '')
  let view = $state<Photo['status']>('approved')
  let firstLoad = true
  // The server serves the files of photos guests cannot see only with a file token, which PocketBase lets live three
  // minutes. A new token changes every such URL, so it is renewed only when needed: images already shown stay as they
  // are, and only a load, an image that failed or a download asks for a fresh one.
  let fileToken = $state('')
  let tokenAt = 0
  async function freshToken(maxAge: number): Promise<void> {
    if (fileToken && Date.now() - tokenAt < maxAge) return
    try {
      fileToken = await pb.files.getToken()
      tokenAt = Date.now()
    } catch (err) {
      error = errorMessage(err)
    }
  }
  const imageUrl = (p: Photo, thumb?: string, download = false) =>
    fileUrl(p, p.image, thumb, { ...(p.status === 'approved' ? {} : { token: fileToken }), ...(download ? { download: true } : {}) })
  function retryImage(p: Photo) {
    if (p.status !== 'approved') void freshToken(5_000)
  }

  async function load() {
    try {
      await freshToken(120_000)
      photos = await pb.collection('photos').getFullList<Photo>({ sort: 'sort,year,created' })
      const pendingNow = photos.filter((p) => p.status === 'pending').length
      onpending?.(pendingNow)
      if (firstLoad && pendingNow > 0) view = 'pending'
      firstLoad = false
      loadError = ''
    } catch (err) {
      loadError = errorMessage(err)
    }
  }
  void load()

  const shown = $derived(photos.filter((p) => p.status === view))
  /** The gallery shows published photos era by era, so that is where their order means something. */
  const groups = $derived.by(() => {
    if (view !== 'approved') return shown.length ? [{ id: '', title: '', items: shown }] : []
    const { byEra, loose } = groupByEra(eras(undefined, defaultLang()), shown)
    const titled = byEra.map((e) => ({ id: e.id, title: e.years ? `${e.title} (${e.years})` : e.title, items: e.items }))
    return [...titled, { id: '', title: a('photos.noEra'), items: loose }].filter((g) => g.items.length)
  })

  let moving = $state(false)

  async function move(items: Photo[], i: number, by: number) {
    moving = true
    const order = [...items]
    ;[order[i], order[i + by]] = [order[i + by], order[i]]
    try {
      // One at a time, and no further than the first refusal: the first move in an era renumbers every photo of it,
      // and sent together those requests ran into the rate limit and left the order half saved.
      for (const [n, p] of order.entries()) {
        if ((n + 1) * 10 !== p.sort && !(await save(p, { sort: (n + 1) * 10 }))) break
      }
    } finally {
      await load()
      moving = false
    }
  }
  const pendingCount = $derived(photos.filter((p) => p.status === 'pending').length)

  async function upload(e: Event) {
    const input = e.currentTarget as HTMLInputElement
    const files = [...(input.files ?? [])]
    input.value = ''
    error = ''
    failed = []
    // Read once: the era picked when the files were chosen, even if another one is picked while they upload.
    const target = era
    uploading += files.length
    for (const file of files) {
      try {
        const data = new FormData()
        data.append('image', await shrinkImage(file))
        data.append('status', 'approved')
        data.append('era', target)
        await pb.collection('photos').create(data)
      } catch (err) {
        failed.push(`${file.name}${a('common.colon')}${errorMessage(err)}`)
      } finally {
        uploading -= 1
      }
    }
    view = 'approved'
    await load()
  }

  // PocketBase writes every field of a record on each update: two saves of one photo sent together (its year, then its
  // caption) would each put back the other's old value. A photo's saves go one after the other.
  const lastSave = new Map<string, Promise<boolean>>()
  function save(p: Photo, patch: Partial<Photo>): Promise<boolean> {
    const run = (lastSave.get(p.id) ?? Promise.resolve(true)).then(() => send(p, patch))
    lastSave.set(p.id, run)
    return run
  }

  async function send(p: Photo, patch: Partial<Photo>): Promise<boolean> {
    try {
      Object.assign(p, await pb.collection('photos').update<Photo>(p.id, patch))
      onpending?.(photos.filter((x) => x.status === 'pending').length)
      return true
    } catch (err) {
      error = errorMessage(err)
      return false
    }
  }

  async function download(p: Photo) {
    await freshToken(60_000)
    const link = document.createElement('a')
    link.href = imageUrl(p, undefined, true)
    link.download = ''
    link.click()
  }

  /** One anchor click per file, spaced out: browsers drop rapid programmatic downloads after the first. */
  async function downloadAll() {
    for (const p of shown) {
      await download(p)
      await new Promise((resolve) => setTimeout(resolve, 400))
    }
  }

  async function remove(p: Photo) {
    if (!confirm(a('photos.deleteConfirm'))) return
    try {
      await pb.collection('photos').delete(p.id)
      photos = photos.filter((x) => x.id !== p.id)
      onpending?.(photos.filter((x) => x.status === 'pending').length)
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }
</script>

<h1>{a('nav.photos')}</h1>
{#if error}<p class="error" role="alert">{error}</p>{/if}
{#if loadError}<p class="error" role="alert">{loadError}</p>{/if}
{#if failed.length}<ul class="error failed" role="alert">{#each failed as line}<li>{line}</li>{/each}</ul>{/if}

<section class="card">
  <h2>{a('photos.add')}</h2>
  <p class="muted">{a('photos.addHelp')}</p>
  <div class="upload">
    <label class="field">{a('photos.era')}<select bind:value={era}>{#each eras(undefined, defaultLang()) as e}<option value={e.id}>{e.title} ({e.years})</option>{/each}</select></label>
    <label class="btn sun">{a('photos.choose')}<input class="sr-only" type="file" multiple accept="image/jpeg,image/png,image/webp" onchange={upload} /></label>
  </div>
  <p role="status" class={{ 'sr-only': !uploading }}>{uploading ? a('photos.uploading', { n: uploading }) : ''}</p>
</section>

<Eras {photos} onchange={load} />

<div class="chips" role="group" aria-label={a('photos.status')}>
  <button type="button" class="chip" aria-pressed={view === 'approved'} onclick={() => (view = 'approved')}>{a('photos.approved')}</button>
  <button type="button" class="chip" aria-pressed={view === 'pending'} onclick={() => (view = 'pending')}>{a('photos.pending', { n: pendingCount })}</button>
  <button type="button" class="chip" aria-pressed={view === 'kept'} onclick={() => (view = 'kept')}>{a('photos.kept', { n: photos.filter((p) => p.status === 'kept').length })}</button>
  <button type="button" class="chip" aria-pressed={view === 'rejected'} onclick={() => (view = 'rejected')}>{a('photos.rejected')}</button>
  {#if shown.length > 1}<button type="button" class="btn small download-all" onclick={downloadAll}>{a('photos.downloadAll', { n: shown.length })}</button>{/if}
</div>

{#each groups as group (group.id)}
{#if group.title}<h2 class="group">{group.title}</h2>{/if}
<div class="grid">
  {#each group.items as p, i (p.id)}
    {const suggested = $derived(p.era ? '' : eraForYear(p.year))}
    <article class="card photo">
      <div class="pic">
        <img src={imageUrl(p, '480x0')} alt={p.caption} loading="lazy" onerror={() => retryImage(p)} />
        {#if view === 'approved' && group.items.length > 1}
          <div class="order">
            <button type="button" class="icon-btn" aria-label={a('photos.moveEarlier')} title={a('photos.moveEarlier')} disabled={moving || i === 0} onclick={() => move(group.items, i, -1)}>←</button>
            <button type="button" class="icon-btn" aria-label={a('photos.moveLater')} title={a('photos.moveLater')} disabled={moving || i === group.items.length - 1} onclick={() => move(group.items, i, 1)}>→</button>
          </div>
        {/if}
      </div>
      {#if p.submittedBy}<p class="muted">{a('photos.submittedBy', { name: p.submittedBy })}</p>{/if}
      <label class="field">{a('photos.year')}<input type="text" maxlength="10" value={p.year} onchange={(e) => save(p, { year: e.currentTarget.value })} /></label>
      <label class="field">{a('photos.caption')}<textarea rows="2" maxlength="200" value={p.caption} onchange={(e) => save(p, { caption: e.currentTarget.value })}></textarea></label>
      <label class="field">{a('photos.era')}{#if suggested}{' '}<span class="hint suggested">{a('photos.eraSuggested')}</span>{/if}<select class={{ suggested }} value={p.era || suggested} onchange={(e) => save(p, { era: e.currentTarget.value })}><option value="">{a('photos.noEra')}</option>{#each eras(undefined, defaultLang()) as e}<option value={e.id}>{e.title}</option>{/each}</select></label>
      {#if suggested && p.status === 'approved'}<button class="btn small" type="button" onclick={() => save(p, { era: suggested })}>{a('photos.useSuggested')}</button>{/if}
      <div class="acts">
        {#if p.status !== 'approved'}<button class="btn small sun" type="button" onclick={() => save(p, { status: 'approved', era: p.era || suggested || eras(undefined, defaultLang()).filter((e) => e.id !== PARTY_ERA).at(-1)?.id || '' })}>{a('photos.publish')}</button>{/if}
        {#if p.status !== 'kept'}<button class="btn small" type="button" title={a('photos.keepHint')} onclick={() => save(p, { status: 'kept' })}>{a('photos.keep')}</button>{/if}
        {#if p.status !== 'rejected'}<button class="btn small" type="button" onclick={() => save(p, { status: 'rejected' })}>{p.status === 'approved' ? a('photos.unpublish') : a('photos.reject')}</button>{/if}
      </div>
      <div class="acts secondary">
        <button class="btn small" type="button" onclick={() => download(p)}>{a('photos.download')}</button>
        <button class="btn small danger" type="button" onclick={() => remove(p)}>{a('common.delete')}</button>
      </div>
    </article>
  {/each}
</div>
{:else}
  <p class="muted">{a('photos.empty')}</p>
{/each}

<style>
  h1 { font-size: 40px; }
  h2 { font-size: 19px; }
  .upload { display: flex; gap: 10px; flex-wrap: wrap; align-items: flex-end; }
  .upload .field { flex: 1 1 220px; }
  .chips { display: flex; gap: 8px; flex-wrap: wrap; }
  .group { font-size: 17px; margin-top: 4px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; }
  .photo { padding: 12px; }
  .pic { position: relative; }
  .photo img { display: block; width: 100%; aspect-ratio: 1 / 1; object-fit: cover; border-radius: 12px; }
  .order { position: absolute; left: 8px; bottom: 8px; display: flex; gap: 6px; }
  .secondary { padding-top: 8px; border-top: 2px dashed var(--lilac-3); }
  .secondary .danger { margin-left: auto; }
  select.suggested { border-style: dashed; background: var(--sun-soft); }
  .hint.suggested { color: var(--plum); font-weight: 700; }
  .download-all { margin-left: auto; }
  .acts { display: flex; gap: 6px; flex-wrap: wrap; }
  .failed { margin: 0; padding-left: 20px; }
</style>
