<script lang="ts">
  import { useSave } from './save.svelte'
  import SaveButton from './SaveButton.svelte'
  import { fill } from '../lib/texts'
  import { pb } from '../lib/pb'
  import { errorMessage } from '../lib/errors'
  import { config, saveConfig } from '../lib/site.svelte'
  import { guardUnsaved } from '../lib/unsaved.svelte'
  import { deviceZone, fromZonedInput, sealed, toZonedInput, validZone } from '../lib/zonedTime'
  import type { RsvpRecord } from '../lib/types'
  import { a, formatDate, uiLang, type AdminKey } from '../i18n/index.svelte'

  let rows = $state<RsvpRecord[]>([])
  let error = $state('')
  let forced = $state(false)

  pb.collection('rsvps')
    .getFullList<RsvpRecord>({ filter: 'message != ""', sort: 'created' })
    .then((r) => (rows = r))
    .catch((err) => (error = errorMessage(err)))

  const reveal = $derived(config()?.messagesRevealDate ?? '')
  const locked = $derived(!forced && sealed(reveal))
  const fillUi = (key: AdminKey) => fill(a(key), {}, undefined, uiLang())
  // Midnight where the party is, not where the organizer saves from: guests and organizers elsewhere unseal together.
  const zone = () => validZone(config()?.timeZone) ?? deviceZone()
  const localDay = (iso: string) => toZonedInput(iso, zone()).slice(0, 10)
  const savedReveal = () => localDay(config()?.messagesRevealDate ?? '')
  let revealLocal = $state(savedReveal())
  const saving = useSave()
  guardUnsaved(() => revealLocal !== savedReveal(), () => a('common.unsavedLeave'))

  function saveReveal() {
    error = ''
    void saving.run(async () => {
      const messagesRevealDate = revealLocal ? fromZonedInput(revealLocal + 'T00:00', zone()) : ''
      await saveConfig(['messagesRevealDate'], () => ({ messagesRevealDate }))
      forced = false
    })
  }

  const revealLabel = $derived(reveal ? formatDate(reveal, { day: 'numeric', month: 'long', year: 'numeric', timeZone: zone() }, uiLang()) : '')
</script>

<h1>{fillUi('messages.title')}</h1>
{#if error || saving.error}<p class="error" role="alert">{error || saving.error}</p>{/if}
<p>{a('messages.count', { n: rows.length })}</p>

<section class="card seal">
  <h2>{a('messages.sealTitle')}</h2>
  <div class="row">
    <label class="field">{fillUi('contents.reveal')} <span class="muted">{a('messages.sealHelp')}</span><input type="date" bind:value={revealLocal} /></label>
    <SaveButton save={saving} onclick={saveReveal} small disabled={revealLocal === savedReveal()} />
  </div>
</section>

{#if locked}
  <section class="card night">
    <h2>{a('messages.sealed', { date: revealLabel })}</h2>
    <p>{fillUi('messages.noCheating')}</p>
    <button class="btn small" type="button" onclick={() => (forced = confirm(a('messages.readConfirm')))}>{a('messages.readAnyway')}</button>
  </section>
{:else}
  <div class="list">
    {#each rows as r (r.id)}
      <article class="card">
        <p class="msg">{r.message}</p>
        <p class="from">— {r.firstName} {r.lastName}</p>
      </article>
    {/each}
  </div>
{/if}

<style>
  h1 { font-size: 40px; }
  h2 { font-size: 19px; }
  .seal .row { display: flex; gap: 10px; align-items: flex-end; flex-wrap: wrap; }
  .seal .field { flex: 1 1 260px; }
  .list { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; }
  .msg { white-space: pre-line; font-size: 16px; }
  .from { font-weight: 700; color: var(--plum); }
</style>
