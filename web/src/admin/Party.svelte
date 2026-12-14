<script lang="ts">
  import { notify, notice } from '../lib/notify.svelte'
  import { placeholder, OPTIONAL_FIELDS } from '../lib/placeholders'
  import { infoLink } from '../lib/spotlight'
  import { guardUnsaved } from '../lib/unsaved.svelte'
  import { config, saveConfig } from '../lib/site.svelte'
  import { errorMessage } from '../lib/pb'
  import { formOf } from '../lib/rsvpForm'
  import FormEditor from './FormEditor.svelte'
  import GuestView from './GuestView.svelte'
  import PhonePreview from './PhonePreview.svelte'
  import { layoutsOf } from '../lib/layout'
  import type { LayoutBlock, LayoutPage } from '../lib/types'
  import type { SiteConfig } from '../lib/types'
  import { a, g } from '../i18n/index.svelte'

  const text = [
    'dateLabel',
    'startLabel',
    'endLabel',
    'rsvpDeadline',
    'venueName',
    'address',
    'city',
    'mapsUrl',
    'wazeUrl',
    'dressCode',
    'dressCodeText',
    'signature',
  ] as const satisfies readonly (keyof SiteConfig)[]
  type TextField = (typeof text)[number]
  type Draft = Pick<SiteConfig, TextField | 'program' | 'contacts' | 'rsvp' | 'infoItems' | 'pages'> & { layout: Record<LayoutPage, LayoutBlock[]> }

  function read(): Draft {
    const c = $state.snapshot(config()!) as SiteConfig
    return { ...(Object.fromEntries(text.map((k) => [k, c[k]])) as Pick<SiteConfig, TextField>), program: c.program, contacts: c.contacts, infoItems: c.infoItems, rsvp: { ...c.rsvp, form: formOf(c) }, layout: layoutsOf(c), pages: { ...c.pages } }
  }

  function toLocal(iso: string): string {
    if (!iso) return ''
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
  }

  let draft = $state<Draft>(read())
  const suggestions = $derived(g('infos.suggestions').split('|').filter((s) => !draft.infoItems.some((i) => i.title.trim().toLowerCase() === s.toLowerCase())))
  const infoBlockLink = '#/info?show=guest.infos.goodToKnow'
  let eventLocal = $state(toLocal(config()!.eventDate))
  let saving = $state(false)
  let previewGo = $state({ path: '' })
  let error = $state('')

  const snapshot = () => JSON.stringify({ draft: $state.snapshot(draft), eventLocal })
  let baseline = snapshot()
  guardUnsaved(() => snapshot() !== baseline)

  async function save() {
    saving = true
    error = ''
    const form = $state.snapshot(draft.rsvp.form ?? []).map((i) =>
      i.kind === 'question' ? { ...i, label: i.label.trim(), options: i.type === 'choice' ? i.options.map((o) => o.trim()).filter(Boolean) : [] } : i,
    )
    const invalid = form.some((i) => i.kind === 'question' && !i.label) ? 'form.needLabel'
      : form.some((i) => i.kind === 'question' && i.type === 'choice' && i.options.length < 2) ? 'form.needOptions' : ''
    if (invalid) {
      error = a(invalid)
      notify(error, 'error')
      saving = false
      return
    }
    draft.rsvp.form = form
    try {
      const mine = { ...$state.snapshot(draft), eventDate: eventLocal ? new Date(eventLocal).toISOString() : '' }
      await saveConfig(() => mine)
      baseline = snapshot()
      notify(a('common.saved'))
    } catch (err) {
      error = errorMessage(err)
      notify(error, 'error')
    } finally {
      saving = false
    }
  }
</script>

<div class="head">
  <h1>{a('nav.party')}</h1>
  <button class="btn sun" type="button" onclick={save} disabled={saving}>{saving ? a('common.saving') : notice.flash ? a('common.savedShort') : a('common.save')}</button>
</div>
{#if error}<p class="error" role="alert">{error}</p>{/if}

<div class="split">
<div class="list">
<GuestView bind:lists={draft.layout} bind:pages={draft.pages} onshow={(path) => (previewGo = { path })} />

<section class="card">
  <h2>{a('contents.practical')}</h2>
  <label class="field">{a('contents.eventDate')}<input type="datetime-local" bind:value={eventLocal} /></label>
  <div class="cols">
    {#each text as key}
      {@const link = key !== 'mapsUrl' && key !== 'wazeUrl'}
      {@const optional = (OPTIONAL_FIELDS as readonly string[]).includes(key)}
      {@const empty = !String(draft[key] ?? '').trim()}
      {@const showsExample = link && !optional && empty}
      <div class="info-field" class:example={showsExample}>
        <label class="field"><span>{a(`contents.${key}`)}{#if optional} <span class="optional">{a('contents.optional')}</span>{/if}</span><input type="text" placeholder={link ? placeholder(key) : 'https://…'} bind:value={draft[key] as string} /></label>
        {#if link}
          <p class="example-note">
            {#if showsExample}<span class="dot" aria-hidden="true"></span>{a('contents.exampleShown')}{:else if optional && empty}{a('contents.hiddenEmpty')}{/if}
            <a href={infoLink(key)} target="_blank" rel="noopener">{a('texts.viewOnSite')}</a>
          </p>
        {/if}
      </div>
    {/each}
  </div>
</section>

<section class="card">
  <h2>{a('infoItems.title')}</h2>
  <p class="muted">{a('infoItems.help')}</p>
  {#each draft.infoItems as item, i}
    <div class="info-item">
      <div class="order">
        <button type="button" class="icon" aria-label={a('eras.moveUp')} title={a('eras.moveUp')} disabled={i === 0} onclick={() => ([draft.infoItems[i - 1], draft.infoItems[i]] = [draft.infoItems[i], draft.infoItems[i - 1]])}>↑</button>
        <button type="button" class="icon" aria-label={a('eras.moveDown')} title={a('eras.moveDown')} disabled={i === draft.infoItems.length - 1} onclick={() => ([draft.infoItems[i], draft.infoItems[i + 1]] = [draft.infoItems[i + 1], draft.infoItems[i]])}>↓</button>
      </div>
      <div class="info-body">
        <input type="text" maxlength="60" aria-label={a('infoItems.itemTitle')} placeholder={a('infoItems.itemTitle')} bind:value={item.title} />
        <textarea rows="2" maxlength="600" aria-label={a('infoItems.itemText')} placeholder={a('infoItems.itemText')} bind:value={item.text}></textarea>
      </div>
      <button type="button" class="icon" aria-label={a('infoItems.remove')} title={a('infoItems.remove')} onclick={() => draft.infoItems.splice(i, 1)}>✕</button>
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
  <div class="opt" class:off={!draft.rsvp.maybe}>
    <label class="opt-head">
      <span class="opt-name">{a('rsvpForm.maybe')}</span>
      <span class="state">{draft.rsvp.maybe ? a('contents.gameOn') : a('contents.gameOff')}</span>
      <input class="switch" type="checkbox" role="switch" bind:checked={draft.rsvp.maybe} />
    </label>
    {#if draft.rsvp.maybe}
      <div class="opt-body">
        <label class="field">{a('rsvpForm.maybeDeadline')} <span class="muted">{a('rsvpForm.maybeDeadlineHint')}</span>
          <input type="text" placeholder={draft.rsvpDeadline || placeholder('rsvpDeadline')} bind:value={draft.rsvp.maybeDeadline} />
        </label>
      </div>
    {:else}
      <p class="opt-off muted">{a('rsvpForm.maybeOff')}</p>
    {/if}
  </div>
  <h3>{a('form.title')}</h3>
  <FormEditor bind:items={draft.rsvp.form!} />
</section>

<section class="card">
  <h2>{a('contents.program')}</h2>
  {#if !draft.program.length}<p class="example-note"><span class="dot" aria-hidden="true"></span>{a('contents.programEmpty')}</p>{/if}
  {#each draft.program as item, i}
    <div class="line">
      <input type="text" aria-label={a('contents.time')} placeholder={g('ph.programTime')} bind:value={item.time} class="short" />
      <input type="text" aria-label={a('contents.activity')} placeholder={g('ph.programLabel')} bind:value={item.label} />
      <button class="btn small" type="button" onclick={() => draft.program.splice(i, 1)}>{a('common.remove')}</button>
    </div>
  {/each}
  <button class="btn small" type="button" onclick={() => draft.program.push({ time: '', label: '' })}>{a('contents.addStep')}</button>
</section>

<section class="card">
  <h2>{a('contents.contacts')}</h2>
  {#if !draft.contacts.length}<p class="example-note"><span class="dot" aria-hidden="true"></span>{a('contents.contactsEmpty')}</p>{/if}
  {#each draft.contacts as contact, i}
    <div class="line">
      <input type="text" aria-label={a('contents.contactName')} placeholder={g('ph.contactName')} bind:value={contact.name} class="short" />
      <input type="text" aria-label={a('contents.phone')} placeholder={g('ph.contactPhone')} bind:value={contact.phone} />
      <input type="text" aria-label={a('contents.note')} placeholder={g('ph.contactNote')} bind:value={contact.note} />
      <button class="btn small" type="button" onclick={() => draft.contacts.splice(i, 1)}>{a('common.remove')}</button>
    </div>
  {/each}
  <button class="btn small" type="button" onclick={() => draft.contacts.push({ name: '', phone: '', note: '' })}>{a('contents.addContact')}</button>
</section>
</div>
<PhonePreview layout={draft.layout} pages={draft.pages} go={previewGo} />
</div>

<button class="btn sun" type="button" onclick={save} disabled={saving}>{saving ? a('common.saving') : notice.flash ? a('common.savedShort') : a('common.save')}</button>

<style>
  .split { display: grid; grid-template-columns: minmax(0, 1fr) 392px; gap: 20px; align-items: start; }
  .list { display: flex; flex-direction: column; gap: 20px; min-width: 0; }
  @media (max-width: 1180px) { .split { grid-template-columns: minmax(0, 1fr); } }
  .head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; position: sticky; top: 0; background: var(--ground); padding: 8px 0; z-index: 2; }
  h1 { font-size: 36px; }
  h2 { font-size: 19px; }
  .cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; }
  .line { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  .line input[type='text'] { flex: 1 1 200px; width: auto; }
  .line .short { flex: 0 1 140px; }
  .optional { font-weight: 400; color: var(--ink-soft); }
  .info-field { display: flex; flex-direction: column; gap: 4px; }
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
  .switch:focus-visible { outline: 3px solid var(--sun); outline-offset: 2px; }
  @media (prefers-reduced-motion: reduce) { .switch, .switch::after { transition: none; } }
  h3 { font-size: 16px; margin: 8px 0 0; }
  .info-item { display: flex; gap: 8px; align-items: flex-start; }
  .info-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
  .order { display: flex; gap: 4px; flex: none; }
  .icon { width: 44px; height: 44px; flex: none; border-radius: 12px; border: 2px solid var(--ink); background: var(--white); color: var(--ink); font: inherit; font-weight: 700; cursor: pointer; }
  .icon:disabled { opacity: 0.35; cursor: default; }
  .icon:hover:not(:disabled) { background: var(--sun); }
  .suggest { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  @media (max-width: 560px) { .info-item { flex-wrap: wrap; } .info-body { flex-basis: 100%; order: 3; } }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--sun); border: 2px solid var(--ink); flex: none; }
</style>
