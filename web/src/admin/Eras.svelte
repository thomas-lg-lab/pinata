<script lang="ts">
  import { notify, notice } from '../lib/notify.svelte'
  import { config, saveConfig } from '../lib/site.svelte'
  import { pb, errorMessage } from '../lib/pb'
  import { eraDefs, autoEraOf, BUILTIN_ERA_IDS, PARTY_ERA } from '../lib/person.svelte'
  import type { EraDef, Photo, SiteConfig } from '../lib/types'
  import { guardUnsaved } from '../lib/unsaved.svelte'
  import { a } from '../i18n/index.svelte'

  let { photos, onchange }: { photos: Photo[]; onchange: () => void } = $props()

  let list = $state<EraDef[]>(eraDefs().map((e) => ({ ...e })))
  let saving = $state(false)
  let error = $state('')

  const counts = $derived(Object.fromEntries(list.map((e) => [e.id, photos.filter((p) => p.era === e.id).length])))
  guardUnsaved(() => dirty)
  const dirty = $derived(JSON.stringify($state.snapshot(list)) !== JSON.stringify(eraDefs()))

  function move(i: number, by: number) {
    const j = i + by
    if (j < 0 || j >= list.length) return
    ;[list[i], list[j]] = [list[j], list[i]]
  }

  function add() {
    list.push({ id: `era-${Math.random().toString(36).slice(2, 8)}`, title: '', years: '' })
  }

  function remove(i: number) {
    const n = counts[list[i].id] ?? 0
    if (n > 0 && !confirm(a('eras.removeConfirm', { n }))) return
    list.splice(i, 1)
  }

  function reset() {
    if (!confirm(a('eras.resetConfirm'))) return
    list = BUILTIN_ERA_IDS.map((id) => ({ id, title: '', years: '' }))
  }

  async function save() {
    error = ''
    const clean = $state.snapshot(list).map((e) => ({ id: e.id, title: e.title.trim(), years: e.years.trim() }))
    if (clean.some((e) => !e.title && !BUILTIN_ERA_IDS.includes(e.id))) {
      error = a('eras.titleRequired')
      notify(error, 'error')
      return
    }
    saving = true
    try {
      const kept = new Set(clean.map((e) => e.id))
      const orphans = photos.filter((p) => p.era && !kept.has(p.era))
      await saveConfig(() => ({ eras: clean }))
      for (const p of orphans) await pb.collection('photos').update(p.id, { era: '' })
      list = eraDefs().map((e) => ({ ...e }))
      notify(a('eras.saved'))
      if (orphans.length) onchange()
    } catch (err) {
      error = errorMessage(err)
      notify(error, 'error')
    } finally {
      saving = false
    }
  }
</script>

<section class="card">
  <div class="head">
    <h2>{a('eras.title')}</h2>
    <button class="btn small sun" type="button" onclick={save} disabled={saving || !dirty}>{saving ? a('common.saving') : notice.flash ? a('common.savedShort') : a('common.save')}</button>
  </div>
  <p class="muted">{a('eras.help')}</p>
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  <ol class="list">
    {#each list as era, i (era.id)}
      {@const auto = autoEraOf(era.id)}
      <li class="row">
        <div class="order">
          <button type="button" class="icon" aria-label={a('eras.moveUp')} title={a('eras.moveUp')} disabled={i === 0} onclick={() => move(i, -1)}>↑</button>
          <button type="button" class="icon" aria-label={a('eras.moveDown')} title={a('eras.moveDown')} disabled={i === list.length - 1} onclick={() => move(i, 1)}>↓</button>
        </div>
        <input type="text" maxlength="60" aria-label={a('eras.eraTitle')} placeholder={auto?.title ?? a('eras.newTitle')} bind:value={era.title} />
        <input type="text" class="short" maxlength="30" aria-label={a('eras.eraYears')} placeholder={auto?.years ?? a('eras.newYears')} bind:value={era.years} />
        <span class="count">{a('eras.photos', { n: counts[era.id] ?? 0 })}{#if era.id === PARTY_ERA} · {a('eras.hiddenWhenEmpty')}{/if}</span>
        <button type="button" class="icon" aria-label={a('eras.remove')} title={a('eras.remove')} onclick={() => remove(i)}>✕</button>
      </li>
    {/each}
  </ol>
  <div class="acts">
    <button class="btn small" type="button" onclick={add}>{a('eras.add')}</button>
    <button class="btn small" type="button" onclick={reset}>{a('eras.reset')}</button>
  </div>
</section>

<style>
  h2 { font-size: 19px; }
  .head { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
  .list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
  .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  .row input { flex: 1 1 200px; width: auto; }
  .row .short { flex: 0 1 150px; }
  .order { display: flex; gap: 4px; }
  .icon { width: 44px; height: 44px; border-radius: 12px; border: 2px solid var(--ink); background: var(--white); color: var(--ink); font: inherit; font-weight: 700; cursor: pointer; }
  .icon:disabled { opacity: 0.35; cursor: default; }
  .icon:hover:not(:disabled) { background: var(--sun); }
  .count { font-size: 13px; color: var(--ink-soft); min-width: 90px; }
  .acts { display: flex; gap: 8px; flex-wrap: wrap; }
</style>
