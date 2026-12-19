<script lang="ts">
  import { saveFrom } from '../lib/save'
  import { notify } from '../lib/notify.svelte'
  import { useSave } from './save.svelte'
  import SaveButton from './SaveButton.svelte'
  import { config, saveSite, saveConfig, siteImage, loadedConfig } from '../lib/site.svelte'
  import { pb } from '../lib/pb'
  import { errorMessage } from '../lib/errors'
  import { checkAccess } from '../lib/access.svelte'
  import { shrinkImage } from '../lib/image'
  import AccessCode from './AccessCode.svelte'
  import { fill, defaultText } from '../lib/texts'
  import { pronouns } from '../lib/person'
  import { brandLogo, brandName } from '../lib/brand'
  import { DEFAULT_THEME, THEME_KEYS, themeOf } from '../lib/theme'
  import { applyTheme } from '../lib/applyTheme'
  import { a, uiLang, LOCALES, LOCALE_IDS, type Locale } from '../i18n/index.svelte'
  import { contrastIssues, type Shade } from '../lib/contrast'
  import type { SiteConfig } from '../lib/types'
  import { guardUnsaved } from '../lib/unsaved.svelte'
  import { swapDefaultLang } from '../lib/translate'

  const start: SiteConfig = $state.snapshot(loadedConfig())
  let lang = $state<Locale>(start.lang)
  /** Every offered language, the default one included, so changing the default keeps the previous one offered. */
  let offered = $state<Locale[]>([...start.langs])
  const langs = $derived<Locale[]>([lang, ...offered.filter((l) => l !== lang)])
  function setDefault(next: Locale) {
    if (!offered.includes(lang)) offered.push(lang)
    lang = next
  }
  function toggle(id: Locale, on: boolean) {
    offered = on ? [...offered, id] : offered.filter((l) => l !== id)
  }
  let person = $state({ ...start.person })
  let brand = $state({ ...start.brand })
  let theme = $state(themeOf(start))
  const issues = $derived(contrastIssues(theme))
  const colorName = (key: Shade) => a(`theme.${key}`)
  const ratio = (n: number) => new Intl.NumberFormat(uiLang(), { maximumFractionDigits: 1 }).format(n)
  const saving = useSave()
  let error = $state('')

  let accessId = $state('')
  let savedCode = $state('')
  let code = $state('')
  let savedPublished = $state(true)
  let published = $state(true)
  // Loaded once: reloaded after a site save, it would put the saved code and box back over a refused, unsaved change.
  pb.collection('access')
    .getFirstListItem<{ id: string; code: string; published: boolean }>('')
    .then((r) => {
      accessId = r.id
      savedCode = r.code
      code = r.code
      savedPublished = published = r.published
    })
    .catch((err) => (error = errorMessage(err)))

  const snapshot = () => JSON.stringify({ langs, person: $state.snapshot(person), brand: $state.snapshot(brand), theme: $state.snapshot(theme) })
  let baseline = snapshot()
  guardUnsaved(() => snapshot() !== baseline || code.trim() !== savedCode || published !== savedPublished, () => a('common.unsavedLeave'))

  const sample = $derived(`${fill(defaultText('share.ogTitle', lang), {}, person, lang)} ${fill(defaultText('game.catch.intro', lang), {}, person, lang)}`)

  $effect(() => {
    applyTheme($state.snapshot(theme))
    return () => applyTheme(themeOf(config()))
  })

  function save() {
    const newCode = code.trim()
    const themeChanged = JSON.stringify($state.snapshot(theme)) !== JSON.stringify(JSON.parse(baseline).theme)
    if (themeChanged && issues.length && !confirm(a('identity.contrastConfirm'))) return
    if (newCode === '' && savedCode !== '' && published && !confirm(a('access.removeConfirm'))) return
    error = ''
    const changes: { code?: string; published?: boolean } = {}
    if (newCode !== savedCode) changes.code = newCode
    if (published !== savedPublished) changes.published = published
    if (!accessId && Object.keys(changes).length) return saving.refuse(a('access.unavailable'))
    void saving.run(async () => {
      baseline = await saveFrom(snapshot(), () => saveConfig(['lang', 'langs', 'person', 'brand', 'theme'], (fresh) => ({
        ...swapDefaultLang(fresh, lang),
        lang,
        langs,
        person: { ...$state.snapshot(person), name: person.name.trim(), age: Number(person.age) || 0, birthYear: person.birthYear ? Number(person.birthYear) : null },
        brand: { name: brand.name.trim(), logo: brand.logo.trim() },
        theme: $state.snapshot(theme),
      })))
      if (!Object.keys(changes).length) return
      // The site is saved by now: said first, so a refused code does not read as nothing saved.
      notify(a('common.saved'))
      const r = await pb.collection('access').update<{ code: string; published: boolean }>(accessId, changes)
      savedCode = r.code
      code = r.code
      savedPublished = published = r.published
      await checkAccess()
      if (!r.published) return a('access.closed')
      if (changes.published) return a('access.opened')
      return savedCode ? a('access.saved') : a('access.removed')
    })
  }

  async function uploadImage(kind: 'hero' | 'face' | 'wink', e: Event) {
    const input = e.currentTarget as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    error = ''
    try {
      const keepTransparency = kind !== 'hero'
      const image = await shrinkImage(file, kind === 'hero' ? 1600 : 600, keepTransparency ? 'image/png' : 'image/jpeg')
      const data = new FormData()
      data.append(kind, image)
      await saveSite(data)
      notify(a('contents.imageSaved'))
    } catch (err) {
      error = errorMessage(err)
      notify(error, 'error')
    }
  }

  const images: ('hero' | 'face' | 'wink')[] = ['hero', 'face', 'wink']
</script>

<div class="head">
  <h1>{a('nav.appearance')}</h1>
  <SaveButton save={saving} onclick={save} />
</div>
{#if error || saving.error}<p class="error" role="alert">{error || saving.error}</p>{/if}

<AccessCode bind:code bind:published saved={savedCode} />

<section class="card">
  <h2>{a('identity.lang')}</h2>
  <p class="muted">{a('identity.langHelp')}</p>
  <div class="cols">
    <label class="field">{a('identity.langLabel')}
      <select value={lang} onchange={(e) => setDefault(e.currentTarget.value as Locale)}>{#each LOCALE_IDS as id}<option value={id}>{LOCALES[id].label}</option>{/each}</select>
    </label>
    <fieldset class="field also">
      <legend>{a('identity.langsAlso')}</legend>
      {#each LOCALE_IDS.filter((id) => id !== lang) as id}
        <label class="inline"><input type="checkbox" checked={langs.includes(id)} onchange={(e) => toggle(id, e.currentTarget.checked)} /> {LOCALES[id].label}</label>
      {/each}
    </fieldset>
  </div>
  {#if lang !== config()?.lang}<p class="muted">{a('identity.langSwap')}</p>{/if}
</section>

<section class="card">
  <h2>{a('identity.person')}</h2>
  <div class="cols">
    <label class="field">{a('identity.name')}<input type="text" maxlength="40" bind:value={person.name} /></label>
    <label class="field">{a('identity.age')}<input type="number" min="1" max="120" bind:value={person.age} /></label>
    <label class="field">{a('identity.birthYear')}<input type="number" min="1900" max="2100" bind:value={person.birthYear} /></label>
    <label class="field">{a('identity.pronoun')}
      <select bind:value={person.pronoun}>{#each pronouns() as p}<option value={p.id}>{p.label}</option>{/each}</select>
    </label>
  </div>
  <p class="preview" aria-live="polite">{a('identity.preview', { sample })}</p>
</section>

<section class="card">
  <h2>{a('contents.keyImages')}</h2>
  <div class="imgs">
    {#each images as kind}
      <div class="img">
        <div class="slot thumb">{#if siteImage(kind)}<img src={siteImage(kind)} alt="" />{:else}{a('contents.noImage')}{/if}</div>
        <strong>{a(`contents.${kind}Title`)}</strong>
        <span class="muted">{a(`contents.${kind}Hint`)}</span>
        <label class="btn small">{a('contents.change')}<input class="sr-only" type="file" accept="image/png,image/jpeg,image/webp" onchange={(e) => uploadImage(kind, e)} /></label>
      </div>
    {/each}
  </div>
</section>

<section class="card">
  <h2>{a('identity.brand')}</h2>
  <p class="muted">{a('identity.brandHelp', { name: brandName(), logo: brandLogo() })}</p>
  <div class="cols">
    <label class="field">{a('identity.brandName')}<input type="text" maxlength="30" placeholder="{person.name}{person.age}" bind:value={brand.name} /></label>
    <label class="field">{a('identity.brandLogo')}<input type="text" maxlength="4" placeholder="{(person.name || '?').charAt(0).toUpperCase()}{person.age}" bind:value={brand.logo} /></label>
  </div>
</section>

<section class="card">
  <h2>{a('identity.colors')}</h2>
  <p class="muted">{a('identity.colorsHelp')}</p>
  <div class="colors">
    {#each THEME_KEYS as key}
      <label class="color"><input type="color" bind:value={theme[key]} /> <span>{colorName(key)}<small>{theme[key]}</small></span></label>
    {/each}
  </div>
  <div class="contrast" role="status">
    {#if issues.length}
      <p class="warn">{a('identity.contrastWarn')}</p>
      <ul>{#each issues as i}<li>{a(i.use === 'text' ? 'identity.contrastPair' : 'identity.contrastFocus', { text: colorName(i.fg), on: colorName(i.on), ratio: ratio(i.ratio) })}</li>{/each}</ul>
    {/if}
  </div>
  <button class="btn small" type="button" onclick={() => (theme = { ...DEFAULT_THEME })}>{a('identity.resetColors')}</button>
</section>


<style>
  .head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; position: sticky; top: var(--bar, 0px); background: var(--ground); padding: 8px 0; z-index: 2; }
  h1 { font-size: 36px; }
  h2 { font-size: 19px; }
  .also { border: 0; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .also legend { padding: 0; margin-bottom: 6px; }
  .inline { display: flex; align-items: center; gap: 8px; min-height: 44px; font-weight: 400; cursor: pointer; }
  .inline input { width: 20px; height: 20px; min-height: 0; accent-color: var(--pink); }
  .cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; }
  .preview { background: var(--lilac-2); border-radius: 12px; padding: 10px 12px; font-weight: 500; }
  .colors { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 10px; }
  .color { display: flex; align-items: center; gap: 10px; font-weight: 700; }
  .color input { width: 48px; height: 40px; padding: 0; border: 2px solid var(--ink); border-radius: 10px; background: none; cursor: pointer; }
  .color span { display: flex; flex-direction: column; }
  .contrast ul { margin: 6px 0 0; padding-left: 20px; }
  .contrast .warn { font-weight: 700; }
  .color small { font-weight: 400; color: var(--ink-soft); font-family: ui-monospace, monospace; }
  .imgs { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 14px; }
  .img { display: flex; flex-direction: column; gap: 6px; align-items: flex-start; }
  .img .btn { margin-top: auto; }
  .slot.thumb { width: 140px; height: 140px; border-radius: 16px; }
</style>
