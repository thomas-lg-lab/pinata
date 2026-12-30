<script lang="ts">
  import { onReturn, trackSubscription } from '../lib/subscription'
  import { copyText } from '../lib/clipboard'
  import { notify } from '../lib/notify.svelte'
  import { brandName } from '../lib/brand'
  import { onDestroy } from 'svelte'
  import { pb } from '../lib/pb'
  import { errorMessage } from '../lib/errors'
  import { config, loadedConfig } from '../lib/site.svelte'
  import { csvFileName, downloadCsv } from '../lib/csv'
  import { a, formatDate, isLocale, LOCALES, uiLang } from '../i18n/index.svelte'
  import { blockOn, questionsOf, answerText, optionId, optionIdsOf } from '../lib/rsvpForm'
  import { sealed } from '../lib/zonedTime'
  import type { FormBlockId, FormQuestion, Presence, RsvpRecord } from '../lib/types'

  let rows = $state<RsvpRecord[]>([])
  let error = $state('')
  let query = $state('')
  let filter = $state<Presence | 'all'>('all')
  let copied = $state(false)

  function localDate(value: string): string {
    return formatDate(value.replace(' ', 'T'), { dateStyle: 'short', timeStyle: 'short' }, uiLang())
  }

  // Several loads can be in flight at once (an event, a reconnection, a return to the tab): only the last one asked
  // may fill the list or report an error, whatever order the answers come back in.
  let asked = 0
  async function load() {
    const turn = ++asked
    try {
      const list = await pb.collection('rsvps').getFullList<RsvpRecord>({ sort: '-created' })
      if (turn !== asked) return
      rows = list
      error = ''
    } catch (err) {
      if (turn === asked) error = errorMessage(err)
    }
  }
  void load()
  let liveOff = $state(false)
  const live = trackSubscription(pb.collection('rsvps').subscribe('*', () => void load()), () => (liveOff = true))
  onDestroy(live.close)
  // PB_CONNECT also fires on the first connection: one more load then, for a list that is right after every
  // reconnection. The SDK calls back a second time once the subscriptions are sent again, so nothing slips in between.
  const reconnected = trackSubscription(pb.realtime.subscribe('PB_CONNECT', () => void load()), () => {})
  onDestroy(reconnected.close)
  onDestroy(onReturn(() => void load()))

  const key = (text: string) => text.trim().toLowerCase()
  /** Replies sharing a full name or a contact: often one guest who replied twice, sometimes two people of one household. */
  const twins = $derived.by(() => {
    const seen = new Map<string, number>()
    const marks = (r: RsvpRecord) => [`n:${key(`${r.firstName} ${r.lastName}`)}`, `c:${key(r.contact)}`].filter((mark) => mark.length > 2)
    for (const r of rows) for (const mark of marks(r)) seen.set(mark, (seen.get(mark) ?? 0) + 1)
    return new Set(rows.filter((r) => marks(r).some((mark) => seen.get(mark)! > 1)).map((r) => r.id))
  })

  const has: Record<FormBlockId, (r: RsvpRecord) => boolean> = {
    guests: (r) => r.guests > 0 || !!r.guestNames,
    diet: (r) => !!r.diet.trim(),
    lodging: (r) => r.lodging,
    carpool: (r) => r.carpoolOffer || r.carpoolNeed,
    song: (r) => !!(r.song.trim() || r.artist.trim()),
    message: (r) => !!r.message.trim(),
  }
  /** A block switched off still shows while some replies carry its data. */
  const shows = (id: FormBlockId) => blockOn(loadedConfig(), id) || rows.some(has[id])
  const showGuests = $derived(shows('guests'))
  const showDiet = $derived(shows('diet'))
  const showLodging = $derived(shows('lodging'))
  const showCarpool = $derived(shows('carpool'))
  const showSong = $derived(shows('song'))
  const showLang = $derived((config()?.langs.length ?? 1) > 1 || new Set(rows.map((r) => r.lang).filter(Boolean)).size > 1)
  const questions = $derived(questionsOf(loadedConfig()))
  const columns = $derived(3 + [showLang, showGuests, showDiet, showLodging || showCarpool, showSong].filter(Boolean).length + questions.length)
  const answer = (q: FormQuestion, r: RsvpRecord) => answerText(q, r.answers?.[q.id], a('replies.csvTrue'), a('replies.answerNo'))

  function tally(q: FormQuestion): { label: string; n: number }[] {
    const values: (string | boolean)[] = q.type === 'yesno' ? [true, false] : optionIdsOf(q)
    const given = rows.map((r) => optionId(q, r.answers?.[q.id])).filter((v) => v !== undefined && v !== '')
    const lines = values.map((v) => ({ label: answerText(q, v, a('replies.yes'), a('replies.no')), n: given.filter((g) => g === v).length }))
    const removed = q.type === 'choice' ? given.filter((g) => typeof g === 'string' && !values.includes(g)).length : 0
    return removed ? [...lines, { label: a('replies.removedOptions'), n: removed }] : lines
  }

  const LABEL = $derived<Record<Presence, string>>({ yes: a('replies.yes'), no: a('replies.no'), maybe: a('replies.maybe') })
  const count = (p: Presence) => rows.filter((r) => r.presence === p).length
  const expected = $derived(rows.filter((r) => r.presence === 'yes').reduce((n, r) => n + 1 + (r.guests || 0), 0))
  const maybe = $derived(rows.filter((r) => r.presence === 'maybe').reduce((n, r) => n + 1 + (r.guests || 0), 0))
  const visible = $derived(
    rows.filter((r) => (filter === 'all' || r.presence === filter) && `${r.firstName} ${r.lastName} ${r.guestNames}`.toLowerCase().includes(query.trim().toLowerCase())),
  )
  const coming = $derived(rows.filter((r) => r.presence !== 'no'))
  const diets = $derived(coming.filter((r) => r.diet.trim()))
  const songs = $derived(
    coming
      .filter((r) => r.song.trim() || r.artist.trim())
      .sort((x, y) => x.artist.localeCompare(y.artist, undefined, { sensitivity: 'base' }) || x.song.localeCompare(y.song, undefined, { sensitivity: 'base' })),
  )
  let playlistCopied = $state(false)

  function songLine(r: RsvpRecord): string {
    return [r.artist.trim(), r.song.trim()].filter(Boolean).join(' – ')
  }

  async function copyPlaylist() {
    if (!(await copyText(songs.map(songLine).join('\n')))) return
    playlistCopied = true
    setTimeout(() => (playlistCopied = false), 2000)
  }

  function logistics(r: RsvpRecord): string {
    return [showLodging && r.lodging && a('replies.lodging'), showCarpool && r.carpoolOffer && a('replies.carpoolOffer'), showCarpool && r.carpoolNeed && a('replies.carpoolNeed')].filter(Boolean).join(', ')
  }

  /** Answers to questions removed from the form stay in the base; the export keeps them so nothing is lost. */
  function oldAnswers(r: RsvpRecord): string {
    const known = new Set(questions.map((q) => q.id))
    const removed = config()?.rsvp.removedQuestions ?? []
    return Object.entries(r.answers ?? {})
      .filter(([id]) => !known.has(id))
      .map(([id, v]) => {
        const q = removed.find((q) => q.id === id)
        if (q) return `${q.label}${a('common.colon')}${answerText(q, v, a('replies.csvTrue'), a('replies.answerNo'))}`
        return v === true ? a('replies.csvTrue') : v === false ? a('replies.answerNo') : String(v)
      })
      .join(' | ')
  }
  const orphans = $derived(rows.some((r) => oldAnswers(r) !== ''))

  function exportCsv() {
    const yes = a('replies.csvTrue')
    type Col = [string, (r: RsvpRecord) => string | number]
    const col = (label: string, value: (r: RsvpRecord) => string | number): Col => [label, value]
    const cols: Col[] = [
      col(a('replies.csvFirstName'), (r) => r.firstName),
      col(a('replies.csvLastName'), (r) => r.lastName),
      col(a('replies.csvContact'), (r) => r.contact),
      col(a('replies.csvReply'), (r) => LABEL[r.presence]),
      ...(showLang ? [col(a('replies.lang'), (r) => (isLocale(r.lang) ? LOCALES[r.lang].label : (r.lang ?? '')))] : []),
      ...(showGuests ? [col(a('replies.csvGuests'), (r) => r.guests), col(a('replies.csvGuestNames'), (r) => r.guestNames)] : []),
      ...(showDiet ? [col(a('replies.csvDiet'), (r) => r.diet)] : []),
      ...(showLodging ? [col(a('replies.csvLodging'), (r) => (r.lodging ? yes : ''))] : []),
      ...(showCarpool ? [col(a('replies.csvCarpoolOffer'), (r) => (r.carpoolOffer ? yes : '')), col(a('replies.csvCarpoolNeed'), (r) => (r.carpoolNeed ? yes : ''))] : []),
      ...(showSong ? [col(a('replies.csvSong'), (r) => r.song), col(a('replies.csvArtist'), (r) => r.artist)] : []),
      ...questions.map((q) => col(q.label, (r) => answer(q, r))),
      ...(orphans ? [col(a('replies.csvOldAnswers'), (r) => oldAnswers(r))] : []),
      ...(shows('message') && !sealed(config()?.messagesRevealDate) ? [col(a('replies.csvMessage'), (r) => r.message)] : []),
      col(a('replies.csvCreated'), (r) => localDate(r.created)),
      col(a('replies.csvUpdated'), (r) => localDate(r.updated)),
    ]
    downloadCsv(csvFileName(a('replies.csvFile'), brandName(), uiLang()), [cols.map(([label]) => label), ...rows.map((r) => cols.map(([, value]) => value(r)))], uiLang())
  }

  async function copyMaybeContacts() {
    const list = rows.filter((r) => r.presence === 'maybe' && r.contact).map((r) => `${r.firstName} ${r.lastName}${a('common.colon')}${r.contact}`)
    if (!(await copyText(list.join('\n')))) return
    copied = true
    setTimeout(() => (copied = false), 2000)
  }

  async function remove(r: RsvpRecord) {
    if (!confirm(a('replies.deleteConfirm', { name: `${r.firstName} ${r.lastName}` }))) return
    try {
      await pb.collection('rsvps').delete(r.id)
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
    await load()
  }
  const showMaybe = $derived((config()?.rsvp.maybe ?? true) || count('maybe') > 0)

  let box = $state<HTMLElement>()
  let scrolls = $state(false)
  $effect(() => {
    if (!box) return
    const scroller = box
    const watcher = new ResizeObserver(() => (scrolls = scroller.scrollWidth > scroller.clientWidth))
    watcher.observe(scroller)
    watcher.observe(scroller.firstElementChild!)
    return () => watcher.disconnect()
  })
</script>

<div class="head">
  <div>
    <h1>{a('nav.replies')}</h1>
    {#if config()?.rsvpDeadline.trim()}<p>{a('replies.deadline', { date: loadedConfig().rsvpDeadline })}</p>{/if}
  </div>
  <div class="actions">
    {#if showMaybe}<button class="btn small" type="button" onclick={copyMaybeContacts}>{copied ? a('replies.copied') : a('replies.copyMaybe')}</button>{/if}
    <span class="sr-only" role="status">{copied ? a('replies.copied') : ''}</span>
    <button class="btn small sun" type="button" onclick={exportCsv}>{a('replies.exportCsv')}</button>
    {#if shows('message') && sealed(config()?.messagesRevealDate)}<span class="muted">{a('replies.sealedExport')}</span>{/if}
  </div>
</div>

{#if error}<p class="error" role="alert">{error}</p>{/if}
{#if liveOff}<p class="muted" role="status">{a('replies.liveOff')}</p>{/if}

<div class="kpis">
  <div class="kpi night"><span>{a('replies.expected')}</span><b>{expected}</b><small>{showMaybe ? a('replies.expectedSub', { n: maybe }) : a('replies.expectedSubPlain')}</small></div>
  <div class="kpi"><span>{a('replies.yes')}</span><b>{count('yes')}</b></div>
  {#if showMaybe}<div class="kpi"><span>{a('replies.maybe')}</span><b>{count('maybe')}</b></div>{/if}
  <div class="kpi"><span>{a('replies.no')}</span><b>{count('no')}</b></div>
  <div class="kpi dashed"><span>{a('replies.received')}</span><b>{rows.length}</b></div>
</div>

<div class="filters">
  <label class="field search">{a('replies.search')}<input type="search" placeholder={a('replies.searchPlaceholder')} bind:value={query} /></label>
  <div role="group" aria-label={a('replies.filter')} class="chips">
    {#each [['all', a('replies.all')], ['yes', a('replies.yes')], ...(showMaybe ? [['maybe', a('replies.maybe')]] : []), ['no', a('replies.no')]] as [id, label]}
      <button type="button" class="chip" aria-pressed={filter === id} onclick={() => (filter = id as Presence | 'all')}>{label}</button>
    {/each}
  </div>
</div>

<div class="table-wrap">
<!-- A keyboard user scrolls the wide table only if its scrolling box takes focus; a box with nothing to scroll stays out of the tab order. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="table-box" role="region" aria-label={a('nav.replies')} tabindex={scrolls ? 0 : undefined} bind:this={box}>
  <table>
    <thead>
      <tr>
        <th scope="col">{a('replies.colGuest')}</th><th scope="col">{a('replies.colReply')}</th>
        {#if showLang}<th scope="col">{a('replies.lang')}</th>{/if}
        {#if showGuests}<th scope="col">{a('replies.colGuests')}</th>{/if}
        {#if showDiet}<th scope="col">{a('replies.colDiet')}</th>{/if}
        {#if showLodging || showCarpool}<th scope="col">{a('replies.colLogistics')}</th>{/if}
        {#if showSong}<th scope="col">{a('replies.colSong')}</th>{/if}
        {#each questions as q (q.id)}<th scope="col">{q.label}</th>{/each}
        <th scope="col"><span class="sr-only">{a('replies.colActions')}</span></th>
      </tr>
    </thead>
    <tbody>
      {#each visible as r (r.id)}
        <tr>
          <th scope="row">{r.firstName} {r.lastName}{#if r.contact}<small>{r.contact}</small>{/if}{#if twins.has(r.id)}<small class="twin">{a('replies.twin')}</small>{/if}</th>
          <td data-label={a('replies.colReply')}><span class="tag {r.presence}">{LABEL[r.presence]}</span></td>
          {#if showLang}<td data-label={a('replies.lang')} class={{ none: !r.lang }}>{r.lang?.toUpperCase() ?? ''}</td>{/if}
          {#if showGuests}<td data-label={a('replies.colGuests')} class={{ none: !r.guests && !r.guestNames }}>{r.guests}{#if r.guestNames}<small>{r.guestNames}</small>{/if}</td>{/if}
          {#if showDiet}<td data-label={a('replies.colDiet')} class={{ none: !r.diet }}>{r.diet}</td>{/if}
          {#if showLodging || showCarpool}<td data-label={a('replies.colLogistics')} class={{ none: !logistics(r) }}>{logistics(r)}</td>{/if}
          {#if showSong}<td data-label={a('replies.colSong')} class={{ none: !songLine(r) }}>{songLine(r)}</td>{/if}
          {#each questions as q (q.id)}<td data-label={q.label} class={{ none: !answer(q, r) }}>{answer(q, r)}</td>{/each}
          <td class="row-actions"><button class="del" type="button" onclick={() => remove(r)} aria-label={a('replies.deleteLabel', { name: r.firstName })}>{a('common.delete')}</button></td>
        </tr>
      {:else}
        <tr><td colspan={columns} class="empty">{rows.length ? a('replies.noMatch') : a('replies.empty')}</td></tr>
      {/each}
    </tbody>
  </table>
</div>
</div>

<div class="summary">
  {#if showDiet}
    <section class="card">
      <h2>{a('replies.diets')}</h2>
      {#if diets.length === 0}<p class="muted">{a('replies.nothing')}</p>
      {:else}<ul>{#each diets as r}<li><b>{r.firstName}</b>{a('common.colon')}{r.diet}</li>{/each}</ul>{/if}
    </section>
  {/if}
  {#if showLodging || showCarpool}
    <section class="card">
      <h2>{a('replies.colLogistics')}</h2>
      <ul>
        {#if showLodging}<li>{a('replies.lodgingCount', { n: coming.filter((r) => r.lodging).length })}</li>{/if}
        {#if showCarpool}<li>{a('replies.offerCount', { n: coming.filter((r) => r.carpoolOffer).length })}</li><li>{a('replies.needCount', { n: coming.filter((r) => r.carpoolNeed).length })}</li>{/if}
      </ul>
    </section>
  {/if}
  {#each questions as q (q.id)}
    <section class="card">
      <h2>{q.label}</h2>
      {#if q.type === 'text'}
        {const given = $derived(rows.filter((r) => answer(q, r)))}
        {#if given.length === 0}<p class="muted">{a('replies.nothing')}</p>
        {:else}<ul>{#each given as r}<li><b>{r.firstName}</b>{a('common.colon')}{answer(q, r)}</li>{/each}</ul>{/if}
      {:else}
        <ul>{#each tally(q) as t}<li><b>{t.label}</b>{a('common.colon')}{t.n}</li>{/each}</ul>
      {/if}
    </section>
  {/each}
  {#if showSong}
  <section class="card sun">
    <h2>{a('replies.playlist')}</h2>
    <p>{a('replies.songs', { n: songs.length })}</p>
    {#if songs.length}<ul>{#each songs as r}<li>{songLine(r)} <small>({r.firstName})</small></li>{/each}</ul>{/if}
    {#if songs.length}<button class="btn small" type="button" onclick={copyPlaylist}>{playlistCopied ? a('replies.playlistCopied') : a('replies.copyPlaylist')}</button>{/if}
  </section>
  {/if}
</div>

<style>
  .head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 12px; }
  h1 { font-size: 40px; }
  h2 { font-size: 19px; }
  .actions { display: flex; gap: 10px; flex-wrap: wrap; }
  .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; }
  .kpi { background: var(--white); border: 2px solid var(--ink); border-radius: 18px; padding: 16px; display: flex; flex-direction: column; }
  .kpi span { font-size: 13px; font-weight: 700; }
  .kpi b { font-family: var(--display); font-size: 34px; }
  .kpi small { font-size: 12px; }
  .kpi.night { --focus: var(--sun); background: var(--ink); color: var(--white); }
  .kpi.night span, .kpi.night small { color: var(--on-night); }
  .kpi.dashed { border-style: dashed; }
  .filters { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-end; }
  .search { flex: 1 1 240px; }
  .chips { display: flex; gap: 6px; flex-wrap: wrap; }
  .chips .chip { min-height: 44px; }
  .table-box { position: relative; overflow-x: auto; background: var(--white); border: 2px solid var(--ink); border-radius: 18px; }
  .table-wrap { container-type: inline-size; }
  table { width: 100%; min-width: 820px; border-collapse: separate; border-spacing: 0; font-size: 14px; text-align: left; }
  th, td { padding: 12px 10px; border-bottom: 1px solid var(--lilac); vertical-align: top; }
  thead th { font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px; color: var(--ink-soft); }
  tbody tr:last-child > * { border-bottom: 0; }
  th:first-child, td:first-child { padding-left: 18px; }
  small { display: block; color: var(--ink-soft); font-weight: 400; }
  /* `anywhere` lets a long name shrink its column; on every cell it would crush the columns instead of letting the table scroll. */
  tbody th, li { overflow-wrap: anywhere; }
  td { overflow-wrap: break-word; }
  tbody th { min-width: 140px; }
  .twin { color: var(--ink); font-weight: 700; }
  .tag { display: inline-block; white-space: nowrap; border-radius: 999px; padding: 3px 10px; font-weight: 700; font-size: 13px; }
  .tag.yes { background: var(--pink); }
  .tag.maybe { background: var(--sun); }
  .tag.no { background: var(--lilac-3); }
  .del { background: none; border: 0; color: var(--red); font: inherit; font-size: 13px; text-decoration: underline; cursor: pointer; min-height: 0; padding: 0; line-height: inherit; }
  .empty { text-align: center; color: var(--ink-soft); }
  .summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; }
  ul { margin: 0; padding-left: 18px; }
  @container (max-width: 760px) {
    .table-box { overflow: visible; background: none; border: 0; border-radius: 0; }
    table { min-width: 0; }
    thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
    tbody { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 10px; }
    tbody th, tbody td { display: block; }
    tbody tr { background: var(--white); border: 2px solid var(--ink); border-radius: 16px; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px; }
    tbody th, tbody td, th:first-child, td:first-child { padding: 0; border: 0; }
    tbody th { font-size: 16px; }
    td[data-label]::before { content: attr(data-label); display: block; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; color: var(--ink-soft); }
    td.none { display: none; }
    .row-actions { align-self: flex-end; margin-top: auto; }
    .empty { background: var(--white); border-radius: 16px; padding: 16px; }
  }
</style>
