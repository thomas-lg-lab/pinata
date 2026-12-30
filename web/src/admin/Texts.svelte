<script lang="ts">
  import PhonePreview from './PhonePreview.svelte'
  import { useSave } from './save.svelte'
  import SaveButton from './SaveButton.svelte'
  import { withPlaceholders } from '../lib/placeholders'
  import { guardUnsaved } from '../lib/unsaved.svelte'
  import { config, saveConfig, siteImage, loadedConfig } from '../lib/site.svelte'
  import { pb } from '../lib/pb'
  import { TEXT_KEYS, fill, defaultText, customText } from '../lib/texts'
  import { brandLogo } from '../lib/brand'
  import { a, aIn, bundle, defaultLang, uiLang, LOCALES, type AdminKey, type Locale, type TextKey } from '../i18n/index.svelte'
  import type { SiteConfig } from '../lib/types'
  import { placeOf, siteLink, type Place } from '../lib/spotlight'
  import { layoutsOf } from '../lib/layout'

  const keys = TEXT_KEYS
  const offered = loadedConfig().langs
  let lang = $state<Locale>(defaultLang())
  const clean = (texts: Record<string, string>) => Object.fromEntries(Object.entries(texts).filter(([, v]) => v.trim()))
  const labels = $derived(bundle(uiLang()).template.labels)
  const groups = $derived([...new Set(keys.map((k) => labels[k].group))])
  /** Edits of every offered language, so switching language keeps what was typed. */
  let all = $state<Record<string, Record<string, string>>>(Object.fromEntries(offered.map((l) => [l, Object.fromEntries(keys.map((k) => [k, customText(k, l)]))])))
  const texts = $derived(all[lang])
  let filter = $state('')
  const saving = useSave()
  /** Blocks and pages are switched in The party; this preview shows them as saved. */
  const layout = $derived(layoutsOf(config()))
  const isDirty = () => offered.some((l) => keys.some((k) => all[l][k].trim() !== customText(k, l).trim()))
  guardUnsaved(isDirty, () => a('common.unsavedLeave'))

  const changed = $derived(keys.filter((k) => texts[k].trim()).length)
  const visible = $derived(
    keys.filter((k) => {
      const q = filter.trim().toLowerCase()
      return !q || labels[k].label.toLowerCase().includes(q) || defaultText(k, lang).toLowerCase().includes(q) || texts[k].toLowerCase().includes(q)
    }),
  )

  const helpParts = $derived(bundle(lang).grammar.help.split(/(\{[^{}]*\})/))

  const party = (key: AdminKey, vars: Record<string, string> = {}) => aIn(lang, key, vars)

  const SAMPLE = { score: 12, moves: 9 }
  let active = $state<TextKey | null>(null)
  let gated = $state(false)

  $effect(() => {
    pb.collection('access')
      .getFirstListItem<{ code: string }>('')
      .then((r) => (gated = r.code.trim() !== ''))
      .catch(() => {})
  })
  const activePlace = $derived<Place | null>(active ? placeOf(active) : null)
  const mock = $derived(activePlace && 'mock' in activePlace && activePlace.mock !== 'none' ? activePlace.mock : null)

  function render(key: TextKey): string {
    return fill(texts[key].trim() || defaultText(key, lang), { ...SAMPLE, n: config()?.quiz.length ?? 0 }, undefined, lang)
  }

  function draft(): SiteConfig['texts'] {
    const mine = $state.snapshot(all)
    return { ...(config()?.texts ?? {}), ...Object.fromEntries(offered.map((l) => [l, clean(mine[l])])) }
  }

  let shown = $state<{ key: TextKey; path: string } | null>(null)
  function show(key: TextKey) {
    active = key
    const place = placeOf(key)
    shown = 'path' in place ? { key, path: place.path } : null
  }

  const preview = $derived({ texts: draft(), layout: $state.snapshot(layout) })

  const save = () => saving.run(async () => {
    const mine = $state.snapshot(all)
    await saveConfig(['texts'], (fresh) => ({ texts: { ...fresh.texts, ...Object.fromEntries(offered.map((l) => [l, clean(mine[l])])) } }))
  })
</script>

<div class="head">
  <h1>{a('nav.texts')}</h1>
  <SaveButton save={saving} onclick={save} />
</div>
{#if saving.error}<p class="error" role="alert">{saving.error}</p>{/if}

<div class="split">
<div class="list">

<section class="card help">
  {#if offered.length > 1}
    <div class="edit-lang" role="group" aria-label={a('texts.editLang')}>
      <span>{a('texts.editLang')}</span>
      {#each offered as l}<button type="button" class="chip" aria-pressed={lang === l} onclick={() => (lang = l)}>{LOCALES[l].label}</button>{/each}
    </div>
  {/if}
  <p>{a('texts.intro', { n: changed })}</p>
  <p>{#each helpParts as part, i}{#if i % 2}<code>{part}</code>{:else}{part}{/if}{/each}</p>
  <label class="field">{a('texts.search')}<input type="search" bind:value={filter} placeholder={a('texts.searchPlaceholder')} /></label>
</section>

{#each groups as group}
  {const items = $derived(visible.filter((k) => labels[k].group === group))}
  {#if items.length}
    <section class="card">
      <h2>{group}</h2>
      {#each items as key (key)}
        {const place = $derived(placeOf(key))}
        {const unsaved = $derived((texts[key].trim()) !== customText(key, lang).trim())}
        <div class={['text', { active: active === key }]}>
          <label class="field">{labels[key].label}
            <textarea rows="2" placeholder={defaultText(key, lang)} bind:value={texts[key]} onfocus={() => show(key)}></textarea>
          </label>
          <div class="under">
            <span class="out">{render(key)}</span>
            <span class="actions">
              {#if texts[key].trim()}<button class="btn small" type="button" onclick={() => (texts[key] = '')}>{a('texts.reset')}</button>{/if}
              {#if 'path' in place && !place.previewOnly}
                <a class="btn small" href={siteLink(key, place.path)} target="_blank" rel="noopener" title={unsaved ? a('texts.unsaved') : undefined}>{a('texts.viewOnSite')}</a>
              {:else if 'note' in place && place.note}
                <span class="where">{place.note}</span>
              {:else if 'path' in place}
                <span class="where">{a('texts.gateOnly')}</span>
              {/if}
            </span>
          </div>
        </div>
      {/each}
    </section>
  {/if}
{/each}
</div>

{#snippet mocks()}
  {#if mock === 'share'}
    <p class="mock-label">{a('texts.mockTab')}</p>
    <div class="tab"><span class="fav">{brandLogo()}</span>{render('share.title')}</div>
    <p class="mock-label">{a('texts.mockShare')}</p>
    {#if gated}<p class="gated">{a('texts.mockGated')}</p>{/if}
    <div class="bubble">
      <div class="link">
        {#if !gated && siteImage('hero', '800x0')}<img src={siteImage('hero', '800x0')} alt="" />{/if}
        <strong>{render(gated ? 'gate.title' : 'share.ogTitle')}</strong>
        <span>{render(gated ? 'gate.text' : 'share.description')}</span>
        <small>{location.host}</small>
      </div>
      <span class="url">{location.origin}/</span>
    </div>
  {:else if mock === 'mail'}
    <p class="mock-label">{a('texts.mockMail')}</p>
    <div class="mail">
      <p><small>{a('texts.mailFrom')}</small> {render('mail.sender')}</p>
      <p><small>{a('texts.mailSubject')}</small> <strong>{render('mail.subject')}</strong></p>
      <hr />
      <p>{party('texts.mailThanks', { name: 'Camille' })}</p>
      <p>{party('texts.mailLink')} <u>{location.origin}/#/reply/…</u></p>
      <p>{party('texts.mailPrivate')}</p>
    </div>
  {:else if mock === 'calendar'}
    {const shown = $derived(withPlaceholders(loadedConfig()))}
    <p class="mock-label">{a('texts.mockCalendar')}</p>
    <div class="event">
      <strong>{render('calendar.summary')}</strong>
      <span>{shown.dateLabel} · {shown.startLabel}</span>
      <span>{[shown.venueName, shown.city].filter(Boolean).join(', ')}</span>
    </div>
  {:else if mock === 'end' && active}
    <p class="mock-label">{a('texts.mockEnd', SAMPLE)}</p>
    <p class="end card">{render(active)}</p>
  {/if}
{/snippet}
<PhonePreview config={preview} {lang} show={shown} note={active ? labels[active].label : a('texts.previewEmpty')} cover={mock ? mocks : undefined} />
</div>

<style>
  .edit-lang { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-weight: 700; }
  .split { display: grid; grid-template-columns: minmax(0, 1fr) 392px; gap: 20px; align-items: start; }
  .list { display: flex; flex-direction: column; gap: 20px; min-width: 0; }
  .text.active { background: var(--lilac-2); margin: 0 -12px; padding: 8px 12px; border-radius: 12px; }
  .mock-label { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--ink-soft); margin: 8px 0 0; }
  .tab { display: flex; gap: 8px; align-items: center; background: var(--white); border: 2px solid var(--ink); border-radius: 10px 10px 0 0; padding: 8px 12px; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .fav { flex: none; display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; background: var(--pink); border: 2px solid var(--ink); font-size: 8px; font-weight: 900; }
  .bubble { align-self: flex-end; width: 88%; background: #D9FDD3; color: #111B21; border-radius: 12px 0 12px 12px; padding: 4px; font-size: 13px; }
  .link { display: flex; flex-direction: column; gap: 2px; background: rgba(0, 0, 0, 0.05); border-radius: 8px; overflow: hidden; padding-bottom: 8px; }
  .link img { width: 100%; height: 150px; object-fit: cover; margin-bottom: 6px; }
  .link strong, .link span, .link small { padding: 0 8px; }
  .link small { color: #667781; }
  .url { display: block; padding: 6px 6px 2px; color: #027EB5; word-break: break-all; }
  .mail, .event { background: var(--white); border: 2px solid var(--ink); border-radius: 14px; padding: 14px; font-size: 14px; display: flex; flex-direction: column; gap: 6px; }
  .mail p { margin: 0; }
  .mail small { display: inline-block; width: 44px; color: var(--ink-soft); }
  .mail hr { border: 0; border-top: 1px solid var(--lilac); width: 100%; }
  .event { border-left: 8px solid var(--pink); }
  .gated { font-size: 13px; background: var(--sun-soft); border-radius: 10px; padding: 8px 10px; margin: 0; }
  .end { font-size: 18px; font-weight: 700; text-align: center; }
  @media (max-width: 1180px) { .split { grid-template-columns: minmax(0, 1fr); } }
  .head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; position: sticky; top: var(--bar, 0px); background: var(--ground); padding: 8px 0; z-index: 2; }
  h1 { font-size: 36px; }
  h2 { font-size: 19px; }
  .help p { font-size: 14px; }
  code { background: var(--lilac-2); border-radius: 6px; padding: 1px 5px; font-size: 13px; }
  .text { display: flex; flex-direction: column; gap: 6px; padding: 8px 0; border-bottom: 1px solid var(--lilac); }
  .text:last-child { border-bottom: 0; }
  textarea::placeholder { color: var(--ink-soft); opacity: 1; }
  .under { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
  .out { font-size: 13px; color: var(--plum); }
  .out::before { content: '→ '; }
  .actions { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  .where { font-size: 13px; color: var(--ink-soft); font-style: italic; }
</style>
