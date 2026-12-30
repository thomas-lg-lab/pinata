<script lang="ts">
  import { t } from '../lib/texts'
  import { pb } from '../lib/pb'
  import { errorMessage } from '../lib/errors'
  import { go, href } from '../lib/router.svelte'
  import { isPreviewToken, saveToken, clearToken, savedToken } from '../lib/myrsvp'
  import { guardUnsaved } from '../lib/unsaved.svelte'
  import type { Presence, Rsvp, SiteConfig } from '../lib/types'
  import { g, guestLang } from '../i18n/index.svelte'
  import { localizeQuestion } from '../lib/translate'
  import { formOf, questionsOf, answersById, COMING_ONLY_BLOCKS } from '../lib/rsvpForm'

  let { c, token = '' }: { c: SiteConfig; token?: string } = $props()

  type Draft = Omit<Rsvp, 'presence'> & { presence: Presence | '' }

  const empty: Draft = {
    firstName: '', lastName: '', contact: '', presence: '', guests: 0, guestNames: '', diet: '',
    lodging: false, carpoolOffer: false, carpoolNeed: false, song: '', artist: '', message: '', answers: {}, lang: guestLang(),
  }
  let form = $state<Draft>({ ...empty })
  let website = $state('')
  let loading = $state(false)
  let saving = $state(false)
  let error = $state('')
  let firstNameError = $state('')
  let presenceError = $state('')
  let firstNameInput = $state<HTMLInputElement>()
  let presenceFieldset = $state<HTMLFieldSetElement>()
  let notFound = $state(false)
  let loadError = $state('')
  let baseline = $state(JSON.stringify(empty))
  guardUnsaved(() => JSON.stringify(form) !== baseline, () => g('rsvp.unsavedLeave'))
  const earlier = $derived(!token && savedToken())

  $effect(() => {
    if (!token || isPreviewToken(token)) return
    loading = true
    pb.send<Rsvp>('/api/party/rsvp/mine', { method: 'GET', headers: { 'X-Reply-Token': token } })
      .then((data) => {
        form = { ...empty, ...data, answers: answersById(questionsOf(c), data.answers ?? {}) }
        baseline = JSON.stringify(form)
        loadedPresence = data.presence
      })
      .catch((err) => {
        if (err?.status === 404) {
          notFound = true
          if (savedToken() === token) clearToken()
        } else {
          loadError = errorMessage(err)
        }
      })
      .finally(() => (loading = false))
  })

  let loadedPresence = $state<Presence | ''>('')
  const items = $derived(formOf(c))
  const coming = $derived(form.presence !== '' && form.presence !== 'no')
  const firstLogistics = $derived(items.find((i) => i.kind === 'block' && i.on && (i.id === 'lodging' || i.id === 'carpool'))?.id)
  const maybeDate = $derived(c.rsvp.maybeDeadline.trim() || c.rsvpDeadline)
  const options = $derived<{ id: Presence; label: string; sub: string; note?: string }[]>([
    { id: 'yes', label: t('rsvp.yes'), sub: t('rsvp.yesSub') },
    { id: 'no', label: t('rsvp.no'), sub: t('rsvp.noSub') },
    ...(c.rsvp.maybe || loadedPresence === 'maybe'
      ? [{ id: 'maybe' as const, label: t('rsvp.maybe'), sub: t('rsvp.maybeSub'), note: maybeDate ? g('rsvp.maybeDeadline', { date: maybeDate }) : undefined }]
      : []),
  ])

  async function submit(event: SubmitEvent) {
    event.preventDefault()
    error = ''
    firstNameError = form.firstName.trim() ? '' : g('rsvp.needFirstName')
    presenceError = form.presence ? '' : g('rsvp.needPresence')
    if (firstNameError) return firstNameInput?.focus()
    if (presenceError) return presenceFieldset?.querySelector('input')?.focus()
    if (token && isPreviewToken(token)) {
      baseline = JSON.stringify(form)
      return go(`thanks/${token}`)
    }
    saving = true
    try {
      if (token) {
        await pb.send('/api/party/rsvp/mine', { method: 'PATCH', headers: { 'X-Reply-Token': token }, body: { ...form, lang: guestLang() } })
        // Opening a link is not enough to make a reply this device's own: a link forwarded by another guest would
        // replace the device's reply, and its owner would then fill in someone else's.
        if (!savedToken()) saveToken(token)
        baseline = JSON.stringify(form)
        go(`thanks/${token}`)
      } else {
        const res = await pb.send<{ token: string }>('/api/party/rsvp', { method: 'POST', body: { ...form, lang: guestLang(), website } })
        saveToken(res.token)
        baseline = JSON.stringify(form)
        go(`thanks/${res.token}`)
      }
    } catch (err) {
      error = errorMessage(err)
    } finally {
      saving = false
    }
  }
</script>

<div class="page">
  <div class="intro">
    <h1>{token ? g('rsvp.changeTitle') : t('rsvp.title')}</h1>
    <p>{#if c.rsvpDeadline}{g('rsvp.deadline', { date: c.rsvpDeadline })}{' '}{/if}{token ? g('rsvp.editHint') : g('rsvp.laterHint')}</p>
  </div>

  {#if notFound}
    <div class="card error" role="alert">
      <p>{g('rsvp.notFound')}</p>
      <a class="btn small" href={href('reply')}>{g('rsvp.answerAgain')}</a>
    </div>
  {:else if loadError}
    <p class="card error" role="alert">{loadError}</p>
  {:else if loading}
    <p class="muted">{g('rsvp.loading')}</p>
  {:else}
    {#if earlier}
      <div class="card">
        <p>{g('rsvp.alreadyReplied')}</p>
        <a class="btn small" href={href(`reply/${earlier}`)}>{g('rsvp.changeMine')}</a>
      </div>
    {/if}
    <form onsubmit={submit} novalidate>
      <div class="two">
        <div class={['field', { invalid: firstNameError }]}>
          <label for="rsvp-first-name">{g('rsvp.firstName')} <span class="hint">{g('rsvp.required')}</span></label>
          <input id="rsvp-first-name" type="text" autocomplete="given-name" required maxlength="60" aria-invalid={firstNameError ? 'true' : undefined} aria-describedby={firstNameError ? 'rsvp-first-name-error' : undefined} bind:this={firstNameInput} bind:value={form.firstName} oninput={() => (firstNameError = '')} />
          {#if firstNameError}<p id="rsvp-first-name-error" class="error">{firstNameError}</p>{/if}
        </div>
        <label class="field">{g('rsvp.lastName')}<input type="text" autocomplete="family-name" maxlength="60" bind:value={form.lastName} /></label>
      </div>
      {#if c.rsvp.contact}
        <label class="field">{g('rsvp.contact')} <span class="hint">{g('rsvp.contactHint')}</span>
          <input type="text" inputmode="email" autocomplete="email" maxlength="120" bind:value={form.contact} />
        </label>
      {/if}
      <div class="honeypot" aria-hidden="true">
        <label>{g('rsvp.website')}<input type="text" tabindex="-1" autocomplete="off" bind:value={website} /></label>
      </div>

      <fieldset bind:this={presenceFieldset} aria-describedby={presenceError ? 'rsvp-presence-error' : undefined}>
        <legend>{g('rsvp.answer')} <span class="legend-hint">{g('rsvp.required')}</span></legend>
        {#if presenceError}<p id="rsvp-presence-error" class="error">{presenceError}</p>{/if}
        {#each options as opt}
          <label class={['choice', { on: form.presence === opt.id, invalid: presenceError }]} data-id={opt.id}>
            <input type="radio" name="presence" value={opt.id} required bind:group={form.presence} onchange={() => (presenceError = '')} />
            <span class="dot" aria-hidden="true"></span>
            <span class="txt"><strong>{opt.label}</strong><span>{opt.sub}</span>{#if opt.note}<span class="note">{opt.note}</span>{/if}</span>
          </label>
        {/each}
      </fieldset>

      {#each items as item (item.kind === 'block' ? 'b:' + item.id : item.id)}
        {#if item.kind === 'block'}
          {#if item.on && (coming || !COMING_ONLY_BLOCKS.includes(item.id))}
            {#if item.id === 'guests'}
              <div class="card stepper">
                <div class="row">
                  <span id="guests-label"><strong>{g('rsvp.guests')}</strong></span>
                  <div class="ctrl">
                    <button type="button" class="icon-btn" aria-label={g('rsvp.removeGuest')} onclick={() => (form.guests = Math.max(0, form.guests - 1))}>−</button>
                    <output aria-labelledby="guests-label">{form.guests}</output>
                    <button type="button" class="icon-btn plus" aria-label={g('rsvp.addGuest')} onclick={() => (form.guests = Math.min(5, form.guests + 1))}>+</button>
                  </div>
                </div>
                {#if form.guests > 0}
                  <label class="field">{g('rsvp.guestNames')}<input type="text" maxlength="200" placeholder={g('rsvp.guestNamesPlaceholder')} bind:value={form.guestNames} /></label>
                {/if}
              </div>
            {:else if item.id === 'diet'}
              <label class="field">{g('rsvp.diet')}<input type="text" maxlength="200" placeholder={g('rsvp.dietPlaceholder')} bind:value={form.diet} /></label>
            {:else if item.id === 'lodging' || item.id === 'carpool'}
              <fieldset class="plain">
                {#if item.id === firstLogistics}<legend class="small-legend">{g('rsvp.logistics')}</legend>{/if}
                {#if item.id === 'lodging'}
                  <label class="check"><input type="checkbox" bind:checked={form.lodging} /> {g('rsvp.lodging')}</label>
                {:else}
                  <label class="check"><input type="checkbox" bind:checked={form.carpoolOffer} /> {g('rsvp.carpoolOffer')}</label>
                  <label class="check"><input type="checkbox" bind:checked={form.carpoolNeed} /> {g('rsvp.carpoolNeed')}</label>
                {/if}
              </fieldset>
            {:else if item.id === 'song'}
              <fieldset class="plain">
                <legend class="small-legend">{g('rsvp.song')}</legend>
                <div class="song">
                  <label class="field">{g('rsvp.songTitle')}<input type="text" maxlength="120" placeholder={g('rsvp.songTitlePlaceholder')} bind:value={form.song} /></label>
                  <label class="field">{g('rsvp.songArtist')}<input type="text" maxlength="120" placeholder={g('rsvp.songArtistPlaceholder')} bind:value={form.artist} /></label>
                </div>
              </fieldset>
            {:else if item.id === 'message'}
              <label class="field">{t('rsvp.message')} <span class="hint">{t('rsvp.messageHint')}</span>
                <textarea rows="3" maxlength="2000" placeholder={g('rsvp.messagePlaceholder')} bind:value={form.message}></textarea>
              </label>
            {/if}
          {/if}
        {:else if coming || !item.comingOnly}
          {const shown = $derived(localizeQuestion(item, guestLang()))}
          {#if item.type === 'text'}
            <label class="field">{shown.label}<input type="text" maxlength="500" value={(form.answers[item.id] as string) ?? ''} oninput={(e) => (form.answers[item.id] = e.currentTarget.value)} /></label>
          {:else}
            <fieldset class="plain">
              <legend class="small-legend">{shown.label}</legend>
              <div class="pills">
                {#each item.type === 'yesno' ? [[true, g('rsvp.qYes')], [false, g('rsvp.qNo')]] : shown.choices as [value, label]}
                  <label class={['pill', { on: form.answers[item.id] === value }]}>
                    <input type="radio" name={item.id} checked={form.answers[item.id] === value} onchange={() => (form.answers[item.id] = value)} />
                    {label}
                  </label>
                {/each}
              </div>
            </fieldset>
          {/if}
        {/if}
      {/each}

      {#if error}<p class="error" role="alert">{error}</p>{/if}
      <button class="btn cta" type="submit" disabled={saving}>{saving ? g('common.sending') : token ? g('rsvp.save') : g('rsvp.send')}</button>
    </form>
  {/if}
</div>

<style>
  .song { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px; }
  .intro { display: flex; flex-direction: column; gap: 8px; }
  h1 { font-size: 44px; }
  form { display: flex; flex-direction: column; gap: 18px; }
  .two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  fieldset { margin: 0; padding: 0; border: 0; display: flex; flex-direction: column; gap: 10px; }
  legend { font-family: var(--display); font-weight: 800; font-size: 22px; margin-bottom: 10px; }
  .legend-hint { font-family: var(--body); font-weight: 400; font-size: 14px; }
  .field.invalid input { border-color: #A0003F; box-shadow: 0 0 0 2px #A0003F; }
  .field .error, fieldset > .error { margin: 0; font-size: 14px; }
  .choice.invalid { border-color: #A0003F; }
  .small-legend { font-family: var(--body); font-weight: 700; font-size: 14px; margin-bottom: 4px; }
  .choice {
    position: relative;
    min-height: 64px;
    border-radius: 18px;
    border: 3px solid var(--ink);
    background: var(--white);
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 14px;
    cursor: pointer;
  }
  .choice input { position: absolute; opacity: 0; pointer-events: none; }
  .choice:has(input:focus-visible) { outline: 3px solid var(--plum); outline-offset: 2px; }
  .choice.on { box-shadow: 4px 4px 0 var(--ink); }
  .choice.on[data-id='yes'] { background: var(--pink); }
  .choice.on[data-id='no'] { background: var(--lilac-3); }
  .choice.on[data-id='maybe'] { background: var(--sun); }
  .pills { display: flex; flex-wrap: wrap; gap: 8px; }
  .pill { position: relative; min-height: 44px; display: inline-flex; align-items: center; padding: 0 16px; border: 2px solid var(--ink); border-radius: 999px; background: var(--white); font-weight: 700; cursor: pointer; }
  .pill input { position: absolute; opacity: 0; pointer-events: none; }
  .pill:has(input:focus-visible) { outline: 3px solid var(--plum); outline-offset: 2px; }
  .pill.on { background: var(--sun); box-shadow: 3px 3px 0 var(--ink); }
  .note { font-size: 13px; font-weight: 700; color: var(--plum); }
  .dot { width: 22px; height: 22px; flex: none; border-radius: 50%; border: 2px solid var(--ink); background: var(--white); }
  .choice.on .dot { background: var(--ink); }
  .txt { display: flex; flex-direction: column; }
  .txt strong { font-size: 17px; }
  .txt span { font-size: 14px; }
  .stepper { padding: 14px; gap: 10px; }
  .row { display: flex; justify-content: space-between; align-items: center; }
  .ctrl { display: flex; align-items: center; gap: 10px; }
  .ctrl .icon-btn { font-size: 22px; font-weight: 700; background: var(--ground); }
  .ctrl .plus { background: var(--sun); }
  output { font-family: var(--display); font-weight: 800; font-size: 24px; min-width: 20px; text-align: center; }
</style>
