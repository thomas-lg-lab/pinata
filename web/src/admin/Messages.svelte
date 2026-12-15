<script lang="ts">
  import { notify, notice } from '../lib/notify.svelte'
  import { fill } from '../lib/person.svelte'
  import { pb, errorMessage } from '../lib/pb'
  import { config, saveConfig } from '../lib/site.svelte'
  import { guardUnsaved } from '../lib/unsaved.svelte'
  import type { SiteConfig } from '../lib/types'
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
  const locked = $derived(!forced && reveal !== '' && new Date(reveal).getTime() > Date.now())
  const fillUi = (key: AdminKey) => fill(a(key), {}, undefined, uiLang())
  /** The date is stored as local midnight in UTC, so reading back its first 10 characters would land a day early east of Greenwich. */
  function localDay(iso: string): string {
    if (!iso) return ''
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
  const savedReveal = () => localDay(config()?.messagesRevealDate ?? '')
  let revealLocal = $state(savedReveal())
  let saving = $state(false)
  guardUnsaved(() => revealLocal !== savedReveal())

  async function saveReveal() {
    saving = true
    error = ''
    try {
      const messagesRevealDate = revealLocal ? new Date(revealLocal + 'T00:00:00').toISOString() : ''
      await saveConfig(['messagesRevealDate'], () => ({ messagesRevealDate }))
      forced = false
      notify(a('common.saved'))
    } catch (err) {
      error = errorMessage(err)
      notify(error, 'error')
    } finally {
      saving = false
    }
  }

  const revealLabel = $derived(reveal ? formatDate(reveal, { day: 'numeric', month: 'long', year: 'numeric' }, uiLang()) : '')
</script>

<h1>{fillUi('messages.title')}</h1>
{#if error}<p class="error" role="alert">{error}</p>{/if}
<p>{a('messages.count', { n: rows.length })}</p>

<section class="card seal">
  <h2>{a('messages.sealTitle')}</h2>
  <div class="row">
    <label class="field">{fillUi('contents.reveal')} <span class="muted">{a('messages.sealHelp')}</span><input type="date" bind:value={revealLocal} /></label>
    <button class="btn small sun" type="button" onclick={saveReveal} disabled={saving || revealLocal === savedReveal()}>{saving ? a('common.saving') : notice.flash ? a('common.savedShort') : a('common.save')}</button>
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
