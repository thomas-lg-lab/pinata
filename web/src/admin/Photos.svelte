<script lang="ts">
  import { notify } from '../lib/notify.svelte'
  import { pb, fileUrl, errorMessage } from '../lib/pb'
  import { shrinkImage } from '../lib/image'
  import { eras, eraForYear, PARTY_ERA } from '../lib/person.svelte'
  import Eras from './Eras.svelte'
  import type { Photo } from '../lib/types'
  import { a } from '../i18n/index.svelte'

  let { onpending }: { onpending?: (count: number) => void } = $props()
  let photos = $state<Photo[]>([])
  let error = $state('')
  let uploading = $state(0)
  let era = $state<string>(eras()[0]?.id ?? '')
  let view = $state<Photo['status']>('approved')
  let firstLoad = true

  async function load() {
    try {
      photos = await pb.collection('photos').getFullList<Photo>({ sort: 'sort,year,created' })
      const pendingNow = photos.filter((p) => p.status === 'pending').length
      onpending?.(pendingNow)
      if (firstLoad && pendingNow > 0) view = 'pending'
      firstLoad = false
    } catch (err) {
      error = errorMessage(err)
    }
  }
  load()

  const shown = $derived(photos.filter((p) => p.status === view))
  const pendingCount = $derived(photos.filter((p) => p.status === 'pending').length)

  async function upload(e: Event) {
    const input = e.currentTarget as HTMLInputElement
    const files = [...(input.files ?? [])]
    input.value = ''
    error = ''
    for (const file of files) {
      uploading += 1
      try {
        const data = new FormData()
        data.append('image', await shrinkImage(file))
        data.append('status', 'approved')
        data.append('era', era)
        await pb.collection('photos').create(data)
      } catch (err) {
        error = `${file.name}${a('common.colon')}${errorMessage(err)}`
      } finally {
        uploading -= 1
      }
    }
    view = 'approved'
    load()
  }

  async function save(p: Photo, patch: Partial<Photo>) {
    try {
      Object.assign(p, await pb.collection('photos').update<Photo>(p.id, patch))
    } catch (err) {
      error = errorMessage(err)
    }
  }

  function downloadUrl(p: Photo): string {
    return `${fileUrl(p, p.image)}?download=1`
  }

  /** One anchor click per file, spaced out: browsers drop rapid programmatic downloads after the first. */
  async function downloadAll() {
    for (const p of shown) {
      const link = document.createElement('a')
      link.href = downloadUrl(p)
      link.download = ''
      link.click()
      await new Promise((resolve) => setTimeout(resolve, 400))
    }
  }

  async function remove(p: Photo) {
    if (!confirm(a('photos.deleteConfirm'))) return
    try {
      await pb.collection('photos').delete(p.id)
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
    load()
  }
</script>

<h1>{a('nav.photos')}</h1>
{#if error}<p class="error" role="alert">{error}</p>{/if}

<section class="card">
  <h2>{a('photos.add')}</h2>
  <p class="muted">{a('photos.addHelp')}</p>
  <div class="upload">
    <label class="field">{a('photos.era')}<select bind:value={era}>{#each eras() as e}<option value={e.id}>{e.title} ({e.years})</option>{/each}</select></label>
    <label class="btn sun">{a('photos.choose')}<input class="sr-only" type="file" multiple accept="image/jpeg,image/png,image/webp" onchange={upload} /></label>
  </div>
  {#if uploading}<p role="status">{a('photos.uploading', { n: uploading })}</p>{/if}
</section>

<Eras {photos} onchange={load} />

<div class="chips" role="group" aria-label={a('photos.status')}>
  <button type="button" class="chip" aria-pressed={view === 'approved'} onclick={() => (view = 'approved')}>{a('photos.approved')}</button>
  <button type="button" class="chip" aria-pressed={view === 'pending'} onclick={() => (view = 'pending')}>{a('photos.pending', { n: pendingCount })}</button>
  <button type="button" class="chip" aria-pressed={view === 'kept'} onclick={() => (view = 'kept')}>{a('photos.kept', { n: photos.filter((p) => p.status === 'kept').length })}</button>
  <button type="button" class="chip" aria-pressed={view === 'rejected'} onclick={() => (view = 'rejected')}>{a('photos.rejected')}</button>
  {#if shown.length > 1}<button type="button" class="btn small download-all" onclick={downloadAll}>{a('photos.downloadAll', { n: shown.length })}</button>{/if}
</div>

<div class="grid">
  {#each shown as p (p.id)}
    {@const suggested = p.era ? '' : eraForYear(p.year)}
    <article class="card photo">
      <img src={fileUrl(p, p.image, '480x0')} alt={p.caption} loading="lazy" />
      {#if p.submittedBy}<p class="muted">{a('photos.submittedBy', { name: p.submittedBy })}</p>{/if}
      <label class="field">{a('photos.year')}<input type="text" maxlength="10" value={p.year} onchange={(e) => save(p, { year: e.currentTarget.value })} /></label>
      <label class="field">{a('photos.caption')}<input type="text" maxlength="200" value={p.caption} onchange={(e) => save(p, { caption: e.currentTarget.value })} /></label>
      <label class="field">{a('photos.era')}{#if suggested} <span class="hint suggested">{a('photos.eraSuggested')}</span>{/if}<select class:suggested value={p.era || suggested} onchange={(e) => save(p, { era: e.currentTarget.value })}><option value="">{a('photos.noEra')}</option>{#each eras() as e}<option value={e.id}>{e.title}</option>{/each}</select></label>
      <label class="field">{a('photos.order')} <span class="hint">{a('photos.orderHint')}</span><input type="number" value={p.sort} onchange={(e) => save(p, { sort: Number(e.currentTarget.value) })} /></label>
      <div class="acts">
        {#if p.status !== 'approved'}<button class="btn small sun" type="button" onclick={() => save(p, { status: 'approved', era: p.era || suggested || eras().filter((e) => e.id !== PARTY_ERA).at(-1)?.id || '' }).then(load)}>{a('photos.publish')}</button>{/if}
        {#if p.status !== 'kept'}<button class="btn small" type="button" title={a('photos.keepHint')} onclick={() => save(p, { status: 'kept' }).then(load)}>{a('photos.keep')}</button>{/if}
        {#if p.status !== 'rejected'}<button class="btn small" type="button" onclick={() => save(p, { status: 'rejected' }).then(load)}>{p.status === 'approved' ? a('common.remove') : a('photos.reject')}</button>{/if}
        <a class="btn small" href={downloadUrl(p)} download>{a('photos.download')}</a>
        <button class="btn small" type="button" onclick={() => remove(p)}>{a('common.delete')}</button>
      </div>
    </article>
  {:else}
    <p class="muted">{a('photos.empty')}</p>
  {/each}
</div>

<style>
  h1 { font-size: 40px; }
  h2 { font-size: 19px; }
  .upload { display: flex; gap: 10px; flex-wrap: wrap; align-items: flex-end; }
  .upload .field { flex: 1 1 220px; }
  .chips { display: flex; gap: 8px; flex-wrap: wrap; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px; }
  .photo { padding: 12px; }
  .photo img { width: 100%; aspect-ratio: 1 / 1; object-fit: cover; border-radius: 12px; }
  select.suggested { border-style: dashed; background: var(--sun-soft); }
  .hint.suggested { color: var(--plum); font-weight: 700; }
  .download-all { margin-left: auto; }
  .acts { display: flex; gap: 6px; flex-wrap: wrap; }
</style>
