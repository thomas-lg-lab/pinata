<script lang="ts">
  import { pb, errorMessage } from '../lib/pb'
  import { a } from '../i18n/index.svelte'
  import UiLang from './UiLang.svelte'

  let { onlogin }: { onlogin: () => void } = $props()

  let methods = $state<{ oauth: { name: string; displayName: string }[]; password: boolean } | null>(null)
  const oidc = $derived(methods?.oauth.find((p) => p.name === 'oidc'))
  let email = $state('')
  let password = $state('')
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
      error = errorMessage(err)
    } finally {
      busy = false
    }
  }
</script>

<div class="page">
  <div class="lang-row"><UiLang /></div>
  <h1>{a('nav.backstage')}</h1>
  <p>{a('login.lead')}</p>
  {#if oidc}
    <button class="btn cta" type="button" onclick={sso} disabled={busy}>{a('login.sso', { provider: oidc.displayName || 'SSO' })}</button>
  {/if}
  {#if methods?.password}
    <form class="card" onsubmit={withPassword}>
      <label class="field">{a('login.email')}<input type="email" autocomplete="username" bind:value={email} /></label>
      <label class="field">{a('login.password')}<input type="password" autocomplete="current-password" bind:value={password} /></label>
      <button class="btn sun" type="submit" disabled={busy}>{a('login.submit')}</button>
    </form>
  {/if}
  {#if methods && !methods.password && methods.oauth.length === 0}
    <p class="card">{a('login.none')}</p>
  {/if}
  {#if error}<p class="error" role="alert">{error}</p>{/if}
</div>

<style>
  .lang-row { display: flex; justify-content: flex-end; }
</style>
