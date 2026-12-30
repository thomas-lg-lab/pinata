<script lang="ts">
  import { moveLabel } from './moveLabel'
  import { swap } from '../lib/swap'
  import { saveFrom } from '../lib/save'
  import { useSave } from './save.svelte'
  import SaveButton from './SaveButton.svelte'
  import { placeholder } from '../lib/placeholders'
  import { INFO_FIELDS, autoValue, whenEmpty, type InfoField } from '../lib/infoFields'
  import { guestTextLink, infoLink } from '../lib/spotlight'
  import { guardUnsaved } from '../lib/unsaved.svelte'
  import { saveConfig, loadedConfig } from '../lib/site.svelte'
  import { ownedKeys } from '../lib/configMerge'
  import { pb } from '../lib/pb'
  import { formOf, cleanFormQuestion, formProblems, pickedOptions, previewForm, questionsOf, removedQuestions, withRetired } from '../lib/rsvpForm'
  import FormEditor from './FormEditor.svelte'
  import TrField from './TrField.svelte'
  import { mergeTr } from '../lib/translate'
  import { deviceZone, fromZonedInput, sameZone, toZonedInput, validZone, zoneChoices } from '../lib/zonedTime'
  import GuestView from './GuestView.svelte'
  import PhonePreview from './PhonePreview.svelte'
  import { layoutsOf } from '../lib/layout'
  import type { FormItem, LayoutBlock, LayoutPage, RsvpRecord } from '../lib/types'
  import { TRANSLATED_FIELDS, type SiteConfig, type TranslatedField } from '../lib/types'
  import { a, gIn, defaultLang, type AdminKey, type Locale } from '../i18n/index.svelte'

  type TextField = InfoField
  const groups: { title: AdminKey; fields: TextField[] }[] = [
    { title: 'contents.groupWhen', fields: ['dateLabel', 'startLabel', 'endLabel'] },
    { title: 'contents.groupWhere', fields: ['venueName', 'address', 'city', 'mapsUrl', 'wazeUrl'] },
    { title: 'contents.groupDressCode', fields: ['dressCode', 'dressCodeText'] },
    { title: 'contents.groupReplies', fields: ['rsvpDeadline', 'signature'] },
  ]
  type Draft = Pick<SiteConfig, TextField | 'program' | 'contacts' | 'rsvp' | 'infoItems' | 'pages' | 'tr'> & { layout: Record<LayoutPage, LayoutBlock[]> }

  function read(): Draft {
    const c: SiteConfig = $state.snapshot(loadedConfig())
    return { ...(Object.fromEntries(INFO_FIELDS.map((k) => [k, c[k]])) as Pick<SiteConfig, TextField>), program: c.program, contacts: c.contacts, infoItems: c.infoItems, rsvp: { ...c.rsvp, form: formOf(c) }, layout: layoutsOf(c), pages: { ...c.pages }, tr: c.tr }
  }


  let draft = $state<Draft>(read())
  const main = defaultLang()
  const others = $derived(loadedConfig().langs.filter((l) => l !== loadedConfig().lang))
  const ex = (key: Parameters<typeof gIn>[1]) => gIn(main, key)
  const translatable = (key: string): key is TranslatedField => (TRANSLATED_FIELDS as readonly string[]).includes(key)
  /** What guests reading `lang` get while the translation is empty. */
  function trPlaceholder(key: TextField, lang: Locale): string {
    const auto = (key === 'dateLabel' || key === 'startLabel') && whenEmpty({ ...info, [key]: '' }, key) === 'auto'
    if (auto) return autoValue(info, key, lang)
    const typed = String(draft[key] ?? '').trim()
    return typed || (whenEmpty(info, key) === 'example' ? placeholder(key, lang) : '')
  }
  const suggestions = $derived(ex('infos.suggestions').split('|').filter((s) => !draft.infoItems.some((i) => i.title.trim().toLowerCase() === s.toLowerCase())))
  const infoBlockLink = guestTextLink('infos.goodToKnow', 'info')
  // The party keeps its zone: an organizer saving from another zone must not move it. Changing the zone keeps the
  // time typed, since the organizer is correcting where 19:00 is, not when they meant.
  const savedZone = validZone(loadedConfig().timeZone) ?? deviceZone()
  let zone = $state(savedZone)
  let eventLocal = $state(toZonedInput(loadedConfig().eventDate, savedZone))
  const saving = useSave()
  let previewGo = $state({ path: '' })
  const when = () => ({ eventDate: eventLocal ? fromZonedInput(eventLocal, zone) : '', timeZone: eventLocal ? zone : '' })
  const info = $derived({ ...draft, ...when() })
  const preview = $derived({ ...info, rsvp: { ...info.rsvp, form: previewForm(info.rsvp.form ?? []) } })
  const EMPTY_NOTE = { auto: 'contents.autoFilled', example: 'contents.exampleShown', hidden: 'contents.hiddenEmpty' } as const

  let checked = $state(false)
  const problems = $derived(checked ? formProblems($state.snapshot(draft.rsvp.form ?? [])) : {})

  const snapshot = () => JSON.stringify({ draft: $state.snapshot(draft), eventLocal, zone: eventLocal ? zone : '' })
  let baseline = snapshot()
  guardUnsaved(() => snapshot() !== baseline, () => a('common.unsavedLeave'))

  function save() {
    const form = $state.snapshot(draft.rsvp.form ?? [])
    const [first] = Object.entries(formProblems(form))
    if (first) {
      // The field says what is wrong once, as it takes focus: no alert or toast on top to read it again.
      checked = true
      saving.error = ''
      document.getElementById(`question-${first[0]}-${first[1]}`)?.focus()
      return
    }
    checked = false
    const cleaned = form.map((i) => (i.kind === 'question' ? cleanFormQuestion(i) : i))
    void saving.run(() => saveForm(cleaned))
  }

  async function saveForm(cleaned: FormItem[]) {
    // Without the replies, nothing says which removed options and questions are still answered: all of them are kept.
    const replies = await pb.collection('rsvps').getFullList<Pick<RsvpRecord, 'answers'>>({ fields: 'answers' }).catch(() => undefined)
    const savedQuestions = questionsOf(loadedConfig())
    draft.rsvp.form = cleaned.map((i) => {
      const saved = i.kind === 'question' ? savedQuestions.find((q) => q.id === i.id) : undefined
      return i.kind === 'question' && saved ? withRetired(i, saved, replies && pickedOptions(saved, replies)) : i
    })
    const removed = removedQuestions(cleaned, loadedConfig(), replies)
    if (removed.length) draft.rsvp.removedQuestions = removed
    else delete draft.rsvp.removedQuestions
    const mine = { ...$state.snapshot(draft), ...when() }
    baseline = await saveFrom(snapshot(), () => saveConfig(ownedKeys(mine), (fresh) => ({ ...mine, tr: mergeTr(fresh.tr, mine.tr, [...TRANSLATED_FIELDS]) }), [...TRANSLATED_FIELDS]))
  }
</script>

<div class="head">
  <h1>{a('nav.party')}</h1>
  <SaveButton save={saving} onclick={save} />
</div>
{#if saving.error}<p class="error" role="alert">{saving.error}</p>{/if}

<div class="split">
<div class="list">
<GuestView bind:lists={draft.layout} bind:pages={draft.pages} onshow={(path) => (previewGo = { path })} />

<section class="card">
  <h2>{a('contents.practical')}</h2>
  {#each others as l}<p class="muted">{a('tr.hint', { lang: l.toUpperCase(), name: a(`langName.${l}`) })}</p>{/each}
  {#each groups as group, gi}
  <h3 class="group">{a(group.title)}</h3>
  {#if gi === 0}
    <label class="field">{a('contents.eventDate')} <span class="hint">{a('contents.eventDateHint')}</span><input type="datetime-local" bind:value={eventLocal} /></label>
    <label class="field">{a('contents.eventZoneLabel')}
      <select bind:value={zone}>{#each zoneChoices(zone) as choice}<option value={choice}>{choice.replaceAll('_', ' ')}</option>{/each}</select>
      {#if !sameZone(zone, deviceZone())}<span class="hint">{a('contents.eventZone', { zone: zone.replaceAll('_', ' ') })}</span>{/if}
    </label>
  {/if}
  <div class={['cols', { translated: others.length > 0 }]}>
    {#each group.fields as key}
      {const link = $derived(key !== 'mapsUrl' && key !== 'wazeUrl')}
      {const mode = $derived(String(draft[key] ?? '').trim() ? null : whenEmpty(info, key))}
      {const auto = $derived(mode === 'auto' ? autoValue(info, key, main) : '')}
      <div class={['info-field', { example: mode === 'example' }]}>
        <div class="label-row">
          <label for="info-{key}">{a(`contents.${key}`)}</label>
          {#if link}<a class="peek" href={infoLink(key)} target="_blank" rel="noopener" aria-label={a('texts.viewFieldOnSite', { field: a(`contents.${key}`) })} title={a('texts.viewFieldOnSite', { field: a(`contents.${key}`) })}>↗</a>{/if}
        </div>
        <input id="info-{key}" type="text" class={{ auto: mode === 'auto' }} placeholder={!link ? 'https://…' : mode === 'auto' ? auto : mode === 'example' ? placeholder(key, main) : ''} bind:value={draft[key]} />
        <p class="example-note">{#if mode === 'example'}<span class="dot" aria-hidden="true"></span>{/if}{#if mode}{a(link || mode !== 'auto' ? EMPTY_NOTE[mode] : 'contents.autoLink')}{/if}</p>
        {#if others.length}<div class="tr-slot">{#if translatable(key)}{#each others as l}<TrField owner={draft} {key} lang={l} main={trPlaceholder(key, l)} label={a(`contents.${key}`)} />{/each}{/if}</div>{/if}
      </div>
    {/each}
  </div>
  {/each}
</section>

<section class="card">
  <h2>{a('infoItems.title')}</h2>
  <p class="muted">{a('infoItems.help')}</p>
  {#each draft.infoItems as item, i}
    <div class="info-item">
      <div class="order">
        <button type="button" class="icon-btn" aria-label={moveLabel('Up', item.title)} title={a('eras.moveUp')} disabled={i === 0} onclick={() => swap(draft.infoItems, i, -1)}>↑</button>
        <button type="button" class="icon-btn" aria-label={moveLabel('Down', item.title)} title={a('eras.moveDown')} disabled={i === draft.infoItems.length - 1} onclick={() => swap(draft.infoItems, i, 1)}>↓</button>
      </div>
      <div class="info-body">
        <input type="text" maxlength="60" aria-label={a('infoItems.itemTitle')} placeholder={a('infoItems.itemTitle')} bind:value={item.title} />
        <textarea rows="2" maxlength="600" aria-label={a('infoItems.itemText')} placeholder={a('infoItems.itemText')} bind:value={item.text}></textarea>
        {#each others as l}
          <TrField owner={item} key="title" lang={l} maxlength={60} main={item.title} label={a('infoItems.itemTitle')} />
          <TrField owner={item} key="text" lang={l} maxlength={600} multiline main={item.text} label={a('infoItems.itemText')} />
        {/each}
      </div>
      <button type="button" class="icon-btn" aria-label={a('infoItems.remove')} title={a('infoItems.remove')} onclick={() => draft.infoItems.splice(i, 1)}>✕</button>
    </div>
  {/each}
  <div class="suggest">
    <button class="btn small" type="button" onclick={() => draft.infoItems.push({ title: '', text: '' })}>{a('infoItems.add')}</button>
    {#each suggestions as title}
      <button class="chip" type="button" onclick={() => draft.infoItems.push({ title, text: '' })}>+ {title}</button>
    {/each}
  </div>
  <p class="example-note">{#if !draft.infoItems.length}{a('infoItems.empty')}{/if} <a href={infoBlockLink} target="_blank" rel="noopener">{a('texts.viewOnSite')}</a></p>
</section>

<section class="card">
  <h2>{a('rsvpForm.title')}</h2>
  <div class={['opt', { off: !draft.rsvp.maybe }]}>
    <label class="opt-head">
      <span class="opt-name">{a('rsvpForm.maybe')}</span>
      <span class="state">{draft.rsvp.maybe ? a('contents.gameOn') : a('contents.gameOff')}</span>
      <input class="switch" type="checkbox" role="switch" bind:checked={draft.rsvp.maybe} />
    </label>
    {#if draft.rsvp.maybe}
      <div class="opt-body">
        <label class="field">{a('rsvpForm.maybeDeadline')} <span class="muted">{a('rsvpForm.maybeDeadlineHint')}</span>
          <input type="text" placeholder={draft.rsvpDeadline || placeholder('rsvpDeadline', main)} bind:value={draft.rsvp.maybeDeadline} />
        </label>
        {#each others as l}<TrField owner={draft} key="maybeDeadline" lang={l} main={draft.rsvp.maybeDeadline || draft.tr[l]?.rsvpDeadline || draft.rsvpDeadline} label={a('rsvpForm.maybeDeadline')} />{/each}
      </div>
    {:else}
      <p class="opt-off muted">{a('rsvpForm.maybeOff')}</p>
    {/if}
  </div>
  <div class={['opt', { off: !draft.rsvp.contact }]}>
    <label class="opt-head">
      <span class="opt-name">{a('rsvpForm.contact')}</span>
      <span class="state">{draft.rsvp.contact ? a('contents.gameOn') : a('contents.gameOff')}</span>
      <input class="switch" type="checkbox" role="switch" bind:checked={draft.rsvp.contact} />
    </label>
    {#if draft.rsvp.contact}
      <p class="opt-body muted">{a('rsvpForm.contactOn')}</p>
    {:else}
      <p class="opt-off muted">{a('rsvpForm.contactOff')}</p>
    {/if}
  </div>
  <h3>{a('form.title')}</h3>
  <FormEditor bind:items={draft.rsvp.form!} {others} {problems} />
</section>

<section class="card">
  <h2>{a('contents.program')}</h2>
  {#if !draft.program.length}<p class="example-note"><span class="dot" aria-hidden="true"></span>{a('contents.programEmpty')}</p>{/if}
  {#each draft.program as item, i}
    <div class="info-item">
      <div class="order">
        <button type="button" class="icon-btn" aria-label={moveLabel('Up', item.label)} title={a('eras.moveUp')} disabled={i === 0} onclick={() => swap(draft.program, i, -1)}>↑</button>
        <button type="button" class="icon-btn" aria-label={moveLabel('Down', item.label)} title={a('eras.moveDown')} disabled={i === draft.program.length - 1} onclick={() => swap(draft.program, i, 1)}>↓</button>
      </div>
      <div class="fields">
        <label class="field small short">{a('contents.time')}<input type="text" placeholder={ex('ph.programTime')} bind:value={item.time} /></label>
        <label class="field small">{a('contents.activity')}<input type="text" placeholder={ex('ph.programLabel')} bind:value={item.label} /></label>
        {#each others as l}
          <div class="tr-row">
            <span class="short"><TrField owner={item} key="time" lang={l} main={item.time} label={a('contents.time')} /></span>
            <TrField owner={item} key="label" lang={l} main={item.label} label={a('contents.activity')} />
          </div>
        {/each}
      </div>
      <button type="button" class="icon-btn" aria-label={a('contents.removeStep')} title={a('contents.removeStep')} onclick={() => draft.program.splice(i, 1)}>✕</button>
    </div>
  {/each}
  <button class="btn small" type="button" onclick={() => draft.program.push({ time: '', label: '' })}>{a('contents.addStep')}</button>
</section>

<section class="card">
  <h2>{a('contents.contacts')}</h2>
  {#if !draft.contacts.length}<p class="example-note"><span class="dot" aria-hidden="true"></span>{a('contents.contactsEmpty')}</p>{/if}
  {#each draft.contacts as contact, i}
    <div class="info-item">
      <div class="order">
        <button type="button" class="icon-btn" aria-label={moveLabel('Up', contact.name)} title={a('eras.moveUp')} disabled={i === 0} onclick={() => swap(draft.contacts, i, -1)}>↑</button>
        <button type="button" class="icon-btn" aria-label={moveLabel('Down', contact.name)} title={a('eras.moveDown')} disabled={i === draft.contacts.length - 1} onclick={() => swap(draft.contacts, i, 1)}>↓</button>
      </div>
      <div class="fields">
        <label class="field small short">{a('contents.contactName')}<input type="text" placeholder={ex('ph.contactName')} bind:value={contact.name} /></label>
        <label class="field small">{a('contents.phone')}<input type="text" placeholder={ex('ph.contactPhone')} bind:value={contact.phone} /></label>
        <label class="field small">{a('contents.note')}<input type="text" placeholder={ex('ph.contactNote')} bind:value={contact.note} /></label>
        {#each others as l}<div class="tr-row"><TrField owner={contact} key="note" lang={l} main={contact.note} label={a('contents.note')} /></div>{/each}
      </div>
      <button type="button" class="icon-btn" aria-label={a('contents.removeContact')} title={a('contents.removeContact')} onclick={() => draft.contacts.splice(i, 1)}>✕</button>
    </div>
  {/each}
  <button class="btn small" type="button" onclick={() => draft.contacts.push({ name: '', phone: '', note: '' })}>{a('contents.addContact')}</button>
</section>
</div>
<PhonePreview config={preview} go={previewGo} />
</div>

<SaveButton save={saving} onclick={save} />

<style>
  .split { display: grid; grid-template-columns: minmax(0, 1fr) 392px; gap: 20px; align-items: start; }
  .list { display: flex; flex-direction: column; gap: 20px; min-width: 0; }
  @media (max-width: 1180px) { .split { grid-template-columns: minmax(0, 1fr); } }
  .head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; position: sticky; top: var(--bar, 0px); background: var(--ground); padding: 8px 0; z-index: 2; }
  h1 { font-size: 36px; }
  h2 { font-size: 19px; }
  .cols { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 0 12px; }
  .group { font-size: 15px; margin: 6px 0 -4px; padding-top: 12px; border-top: 2px dashed var(--lilac-3); }
  .group:first-of-type { border-top: 0; padding-top: 0; }
  .tr-row { flex-basis: 100%; display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
  .tr-row:has(.short) { grid-template-columns: minmax(0, 140px) minmax(0, 1fr); }
  .cols.translated .info-field { grid-row: span 4; }
  .tr-slot { display: flex; flex-direction: column; gap: 6px; }
  .info-body :global(.tr) { margin-left: 0; }
  .fields { flex: 1; min-width: 0; display: flex; gap: 8px; align-items: flex-end; flex-wrap: wrap; }
  .fields .field { flex: 1 1 180px; min-width: 0; }
  .fields .short { flex: 0 1 130px; }
  .field.small { font-size: 13px; gap: 4px; }
  .info-field input.auto { background: var(--lilac-2); }
  .info-field input.auto::placeholder { color: var(--ink); opacity: 0.85; }
  .info-field { display: grid; grid-template-rows: subgrid; grid-row: span 3; row-gap: 6px; padding-bottom: 12px; }
  .label-row { display: flex; align-items: flex-end; justify-content: space-between; gap: 8px; min-height: 32px; font-weight: 700; font-size: 14px; }
  .example-note:empty { display: none; }
  .peek { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; border-radius: 10px; font-weight: 700; color: var(--plum); text-decoration: none; }
  .peek:hover { background: var(--lilac-2); }
  .info-field.example input { border-style: dashed; background: var(--sun-soft); }
  .example-note { margin: 0; font-size: 12px; color: var(--ink-soft); display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .example-note a { font-weight: 700; color: var(--plum); }
  .opt { border: 2px solid var(--ink); border-radius: 16px; background: var(--white); overflow: hidden; }
  .opt.off { border-style: dashed; background: transparent; }
  .opt-head { display: flex; align-items: center; gap: 10px; min-height: 56px; padding: 8px 14px; cursor: pointer; }
  .opt:not(.off) .opt-head { background: var(--sun-soft, var(--lilac-2)); border-bottom: 2px solid var(--ink); }
  .opt-name { font-weight: 800; flex: 1; }
  .state { font-size: 13px; color: var(--ink-soft); }
  .opt-body { padding: 14px; }
  .opt-off { margin: 0; padding: 0 14px 12px; font-size: 13px; }
  .switch { appearance: none; flex: none; width: 48px; height: 28px; min-height: 0; padding: 0; border: 2px solid var(--ink); border-radius: 999px; background: var(--white); position: relative; cursor: pointer; transition: background 0.15s; }
  .switch::after { content: ''; position: absolute; top: 2px; left: 2px; width: 20px; height: 20px; border-radius: 50%; background: var(--white); border: 2px solid var(--ink); box-sizing: border-box; transition: transform 0.15s; }
  .switch:checked { background: var(--pink); }
  .switch:checked::after { transform: translateX(20px); }
  @media (prefers-reduced-motion: reduce) { .switch, .switch::after { transition: none; } }
  h3 { font-size: 16px; margin: 8px 0 0; }
  .info-item { display: flex; gap: 8px; align-items: flex-start; }
  .info-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
  .order { display: flex; gap: 4px; flex: none; }
  .suggest { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .info-item:has(.fields) { align-items: flex-end; }
  @media (max-width: 560px) { .info-item { flex-wrap: wrap; } .info-body, .fields { flex-basis: 100%; order: 3; } }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--sun); border: 2px solid var(--ink); flex: none; }
</style>
