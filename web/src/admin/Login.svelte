<script lang="ts">
  import { ADMIN_TEXTS } from '../i18n/adminTexts'
  import { pb } from '../lib/pb'
  import { errorMessage } from '../lib/errors'
  import { a, registerAdminTexts } from '../i18n/index.svelte'
  import UiLang from './UiLang.svelte'

  let { onlogin }: { onlogin: () => void } = $props()
  registerAdminTexts(ADMIN_TEXTS)

  let methods = $state<{ oauth: { name: string; displayName: string }[]; password: boolean } | null>(null)
  const oidc = $derived(methods?.oauth.find((p) => p.name === 'oidc'))
  let email = $state('')
  let password = $state('')
  let showPassword = $state(false)
  let error = $state('')
  let busy = $state(false)

  $effect(() => {
    pb.collection('organizers')
      .listAuthMethods()
      .then((m) => (methods = { oauth: m.oauth2.enabled ? m.oauth2.providers.map((p) => ({ name: p.name, displayName: p.displayName })) : [], password: m.password.enabled }))
      .catch(() => (methods = { oauth: [], password: false }))
  })

  async function sso() {
    busy = true
    error = ''
    try {
      await pb.collection('organizers').authWithOAuth2({ provider: 'oidc' })
      onlogin()
    } catch (err) {
      error = (err as { status?: number })?.status === 403 ? a('login.notOrganizer') : errorMessage(err)
    } finally {
      busy = false
    }
  }

  async function withPassword(e: SubmitEvent) {
    e.preventDefault()
    busy = true
    error = ''
    try {
      await pb.collection('organizers').authWithPassword(email, password)
      onlogin()
    } catch (err) {
      // PocketBase answers a wrong password and an unknown address alike, with this message; its other 400s say why.
      error = (err as { response?: { message?: string } })?.response?.message === 'Failed to authenticate.' ? a('login.wrong') : errorMessage(err)
    } finally {
      busy = false
    }
  }
</script>

<main class="page">
  <div class="lang-row"><UiLang /></div>
  <h1>{a('nav.backstage')}</h1>
  <p>{a('login.lead')}</p>
  {#if oidc}
    <button class="btn cta" type="button" onclick={sso} disabled={busy}>{a('login.sso', { provider: oidc.displayName || 'SSO' })}</button>
  {/if}
  {#if methods?.password}
    <form class="card" onsubmit={withPassword}>
      <label class="field">{a('login.email')}<input type="email" autocomplete="username" bind:value={email} /></label>
      <label class="field">{a('login.password')}
        <span class="secret">
          <input type={showPassword ? 'text' : 'password'} autocomplete="current-password" bind:value={password} />
          <button type="button" class="peek" aria-pressed={showPassword} aria-label={a(showPassword ? 'login.hidePassword' : 'login.showPassword')} title={a(showPassword ? 'login.hidePassword' : 'login.showPassword')} onclick={() => (showPassword = !showPassword)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />{#if showPassword}<path d="M3 3l18 18" />{/if}</svg>
          </button>
        </span>
      </label>
      <button class="btn sun" type="submit" disabled={busy}>{a('login.submit')}</button>
    </form>
  {/if}
  {#if methods && !methods.password && methods.oauth.length === 0}
    <p class="card">{a('login.none')}</p>
  {/if}
  {#if error}<p class="error" role="alert">{error}</p>{/if}
</main>

<style>
  .lang-row { display: flex; justify-content: flex-end; }
  .secret { position: relative; display: block; }
  .secret input { padding-right: 52px; }
  .peek { position: absolute; top: 4px; right: 4px; bottom: 4px; width: 44px; display: flex; align-items: center; justify-content: center; border: 0; border-radius: 10px; background: none; color: var(--ink); cursor: pointer; padding: 0; }
  .peek:hover { background: var(--lilac); }
  .peek:focus-visible { outline: 2px solid var(--ink); outline-offset: -2px; }
</style>
