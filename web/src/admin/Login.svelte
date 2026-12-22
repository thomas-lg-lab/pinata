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

  const SSO_KEY = 'pinata.sso'
  // The provider must send the browser back to the address it was registered with; the server forwards its answer
  // to this page (guard.pb.js).
  const redirectURL = () => new URL('/api/oauth2-redirect', window.location.origin).href

  // The login leaves the page for the provider rather than opening a popup, which looks like phishing, is blocked by
  // in-app browsers and could not close itself once the provider had been on screen.
  async function sso() {
    busy = true
    error = ''
    try {
      const provider = (await pb.collection('organizers').listAuthMethods()).oauth2.providers.find((p) => p.name === 'oidc')
      if (!provider) {
        error = a('login.ssoFailed')
        busy = false
        return
      }
      sessionStorage.setItem(SSO_KEY, JSON.stringify({ state: provider.state, codeVerifier: provider.codeVerifier }))
      window.location.assign(provider.authURL + encodeURIComponent(redirectURL()))
    } catch (err) {
      error = errorMessage(err)
      busy = false
    }
  }

  async function finishSso(returned: URLSearchParams) {
    const saved = JSON.parse(sessionStorage.getItem(SSO_KEY) ?? 'null') as { state: string; codeVerifier: string } | null
    sessionStorage.removeItem(SSO_KEY)
    // A reload must not swap the same code twice, and the code has no business staying in the address bar.
    history.replaceState(history.state, '', window.location.pathname + window.location.hash)
    const code = returned.get('code')
    if (!saved || saved.state !== returned.get('state') || !code) {
      error = a('login.ssoFailed')
      return
    }
    busy = true
    try {
      await pb.collection('organizers').authWithOAuth2Code('oidc', code, saved.codeVerifier, redirectURL())
      onlogin()
    } catch (err) {
      error = (err as { status?: number })?.status === 403 ? a('login.notOrganizer') : errorMessage(err)
    } finally {
      busy = false
    }
  }

  const returned = new URLSearchParams(window.location.search)
  if (returned.has('state')) {
    void finishSso(returned)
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

  // Back from the provider can restore this page from the back/forward cache, with busy still set by sso().
  function restored(e: PageTransitionEvent) {
    if (e.persisted) busy = false
  }
</script>

<svelte:window onpageshow={restored} />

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
