<script lang="ts">
  import { moveLabel } from './moveLabel'
  import { useSave } from './save.svelte'
  import SaveButton from './SaveButton.svelte'
  import { config, saveConfig } from '../lib/site.svelte'
  import { pb } from '../lib/pb'
  import { eraDefs, autoEraOf, BUILTIN_ERA_IDS, PARTY_ERA } from '../lib/person.svelte'
  import type { EraDef, Photo } from '../lib/types'
  import { guardUnsaved } from '../lib/unsaved.svelte'
  import { a } from '../i18n/index.svelte'
  import TrField from './TrField.svelte'

  let { photos, onchange }: { photos: Photo[]; onchange: () => void } = $props()

  const others = $derived((config()?.langs ?? []).filter((l) => l !== config()?.lang))
  // A deep copy: a shallow one would share each era's `tr` with the live config, so typing a translation would edit the site before saving.
  const editable = (): EraDef[] => $state.snapshot(eraDefs())
  let list = $state<EraDef[]>(editable())
  const saving = useSave()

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

  function trOf(e: EraDef): Pick<EraDef, 'tr'> {
    const tr = Object.fromEntries(
      Object.entries(e.tr ?? {}).flatMap(([l, t]) => (t?.title?.trim() ? [[l, { title: t.title.trim() }]] : [])),
    ) as EraDef['tr']
    return Object.keys(tr!).length ? { tr } : {}
  }

  const needsTitle = (e: EraDef) => !e.title.trim() && !BUILTIN_ERA_IDS.includes(e.id)
  let checked = $state(false)
  const untitled = $derived(checked ? new Set(list.filter(needsTitle).map((e) => e.id)) : new Set<string>())

  function save() {
    const first = list.find(needsTitle)
    if (first) {
      // The field says what is wrong once, as it takes focus: no alert or toast on top to read it again.
      checked = true
      saving.error = ''
      document.getElementById(`era-${first.id}-title`)?.focus()
      return
    }
    checked = false
    const clean = $state.snapshot(list).map((e) => ({ id: e.id, title: e.title.trim(), years: e.years.trim(), ...trOf(e) }))
    void saving.run(async () => {
      const kept = new Set(clean.map((e) => e.id))
      const orphans = photos.filter((p) => p.era && !kept.has(p.era))
      await saveConfig(['eras'], () => ({ eras: clean }))
      for (const p of orphans) await pb.collection('photos').update(p.id, { era: '' })
      list = editable()
      if (orphans.length) onchange()
      return a('eras.saved')
    })
  }
</script>

<section class="card">
  <div class="head">
    <h2>{a('eras.title')}</h2>
    <SaveButton save={saving} onclick={save} small disabled={!dirty} />
  </div>
  <p class="muted">{a('eras.help')}</p>
  {#if saving.error}<p class="error" role="alert">{saving.error}</p>{/if}
  <ol class="list">
    {#each list as era, i (era.id)}
      {@const auto = autoEraOf(era.id)}
      <li class="row">
        <div class="order">
          <button type="button" class="icon-btn" aria-label={moveLabel('Up', era.title || auto?.title || '')} title={a('eras.moveUp')} disabled={i === 0} onclick={() => move(i, -1)}>↑</button>
          <button type="button" class="icon-btn" aria-label={moveLabel('Down', era.title || auto?.title || '')} title={a('eras.moveDown')} disabled={i === list.length - 1} onclick={() => move(i, 1)}>↓</button>
        </div>
        <input id="era-{era.id}-title" type="text" class:auto={auto && !era.title} maxlength="60" aria-label={a('eras.eraTitle')} placeholder={auto?.title ?? a('eras.newTitle')} aria-invalid={untitled.has(era.id) ? 'true' : undefined} aria-describedby={untitled.has(era.id) ? `era-${era.id}-error` : undefined} bind:value={era.title} />
        <input type="text" class="short" class:auto={auto && !era.years} maxlength="30" aria-label={a('eras.eraYears')} placeholder={auto?.years ?? a('eras.newYears')} bind:value={era.years} />
        {#if untitled.has(era.id)}<p class="error problem" id="era-{era.id}-error">{a('eras.titleMissing')}</p>{/if}
        {#each others as l}<span class="tr-title"><TrField owner={era} key="title" lang={l} maxlength={60} main={era.title || autoEraOf(era.id, config(), l)?.title || ''} label={a('eras.eraTitle')} /></span>{/each}
        <span class="count">{#if auto && !era.title && !era.years}<span class="tag" title={a('eras.autoHint')}>{a('eras.auto')}</span>{/if}{a('eras.photos', { n: counts[era.id] ?? 0 })}{#if era.id === PARTY_ERA}{` · ${a('eras.hiddenWhenEmpty')}`}{/if}</span>
        <button type="button" class="icon-btn remove" aria-label={a('eras.remove')} title={a('eras.remove')} onclick={() => remove(i)}>✕</button>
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
  .row { display: grid; grid-template-columns: auto minmax(0, 2fr) minmax(0, 1fr) auto; gap: 4px 8px; align-items: center; }
  .row .remove { grid-row: 1; grid-column: 4; }
  .order { display: flex; gap: 4px; }
  .tr-title, .problem { grid-column: 2 / 4; }
  .count { grid-column: 2 / 4; font-size: 13px; color: var(--ink-soft); display: flex; gap: 8px; flex-wrap: wrap; }
  .row input.auto { background: var(--lilac-2); }
  .row input.auto::placeholder { color: var(--ink); opacity: 1; }
  .tag { font-weight: 700; color: var(--plum); }
  .acts { display: flex; gap: 8px; flex-wrap: wrap; }
</style>
