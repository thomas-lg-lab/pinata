<script lang="ts">
  import { gamePath } from '../lib/routes'
  import { t } from '../lib/texts'
  import Face from '../components/Face.svelte'
  import { href } from '../lib/router.svelte'
  import { pb } from '../lib/pb'
  import { isPreviewToken, PREVIEW_NO_TOKEN } from '../lib/myrsvp'
  import { config } from '../lib/site.svelte'
  import { playableGames } from '../lib/layout'
  import { g } from '../i18n/index.svelte'
  import type { Presence, Rsvp } from '../lib/types'

  let { token }: { token: string } = $props()

  const link = $derived(`${location.origin}${location.pathname}#/reply/${token}`)
  let copied = $state(false)
  let copyError = $state('')
  let linkBox = $state<HTMLElement>()
  let firstName = $state('')
  let presence = $state<Presence>()

  const festive = $derived(presence !== undefined && presence !== 'no')
  const c = $derived(config())
  const games = $derived(c?.games)
  $effect(() => {
    if (isPreviewToken(token)) {
      presence = token === PREVIEW_NO_TOKEN ? 'no' : 'yes'
      return
    }
    pb.send<Rsvp>('/api/party/rsvp/mine', { headers: { 'X-Reply-Token': token } })
      .then((r) => {
        firstName = r.firstName
        presence = r.presence
      })
      .catch(() => (presence = 'yes'))
  })

  async function copy() {
    copyError = ''
    try {
      await navigator.clipboard.writeText(link)
      copied = true
    } catch {
      // Over plain http navigator.clipboard is undefined: that TypeError lands here too.
      copied = false
      copyError = g(window.isSecureContext ? 'thanks.copyFailed' : 'thanks.copyNeedsHttps')
      if (linkBox) getSelection()?.selectAllChildren(linkBox)
    }
  }

  const confetti = Array.from({ length: 28 }, (_, i) => ({
    left: Math.random() * 100,
    delay: Math.random() * 0.8,
    color: ['var(--sun)', 'var(--ink)', 'var(--white)', 'var(--lilac-3)'][i % 4],
    rot: Math.round(Math.random() * 360),
  }))
</script>

<main class="screen">
  {#if festive}
    <div class="confetti" aria-hidden="true">
      {#each confetti as p}
        <span style:left="{p.left}%" style:background={p.color} style:animation-delay="{p.delay}s" style:--rot="{p.rot}deg"></span>
      {/each}
    </div>
  {/if}
  <div class="inner">
    <div class="face">
      <Face size={200} kind="wink" label={t('thanks.winkAlt')} />
      {#if festive}<span class="yes">{t('thanks.sticker')}</span>{/if}
    </div>
    <h1>{g('thanks.title', { name: firstName })}</h1>
    <p class={['lead', { pending: !presence }]}>{t(presence === 'no' ? 'thanks.leadNo' : 'thanks.lead')}</p>
    <div class="card left">
      <strong>{g('thanks.keepTitle')}</strong>
      <span>{g('thanks.keepText')}{#if c?.rsvp.contact}{' '}{g('thanks.keepMail')}{/if}</span>
      <a class="link" href={link} bind:this={linkBox}><code>{link}</code></a>
      <button class="btn small sun" type="button" onclick={copy}>{copied ? g('thanks.copied') : g('thanks.copy')}</button>
      <p role="status" class={['error', { 'sr-only': !copyError }]}>{copyError || (copied ? g('thanks.copied') : '')}</p>
    </div>
    <div class="actions">
      {#if games?.bonk}
        <a class="btn cta sunny" href={href(gamePath('bonk'))}>{t('thanks.cta')}</a>
      {:else if c && playableGames(c).length > 0}
        <a class="btn cta sunny" href={href('games')}>{g('thanks.ctaGames')}</a>
      {/if}
      <a class="home" href={href('')}>{g('common.backHome')}</a>
    </div>
  </div>
</main>

<style>
  .screen { position: relative; overflow: hidden; background: var(--pink); min-height: 100vh; }
  .inner { max-width: 440px; margin: 0 auto; padding: 56px 24px 32px; display: flex; flex-direction: column; align-items: center; gap: 20px; text-align: center; }
  .face { position: relative; }
  .face :global(img), .face :global(.placeholder) { border: 4px solid var(--ink); box-shadow: 6px 6px 0 var(--ink); }
  .yes { position: absolute; right: -18px; top: 8px; background: var(--sun); border: 2px solid var(--ink); border-radius: 12px; padding: 6px 10px; font-weight: 800; font-family: var(--display); transform: rotate(10deg); }
  h1 { font-size: 44px; }
  .lead { font-size: 17px; }
  .pending { visibility: hidden; }
  .left { text-align: left; width: 100%; }
  .link { display: block; background: var(--ground); border-radius: 8px; padding: 8px; }
  code { font-size: 12px; word-break: break-all; }
  .actions { width: 100%; display: flex; flex-direction: column; gap: 10px; }
  .sunny { background: var(--sun); font-size: 20px; }
  .home { font-weight: 700; min-height: 44px; display: flex; align-items: center; justify-content: center; }
  /* The plum of the global link hover is too dark on the pink screen. */
  .home:hover { color: var(--ink); text-decoration-thickness: 3px; }
  .confetti { position: fixed; inset: 0; overflow: hidden; pointer-events: none; }
  .confetti span { position: absolute; top: -20px; width: 12px; height: 6px; border-radius: 2px; animation: drop 2.6s ease-in forwards; transform: rotate(var(--rot)); }
  @keyframes drop { to { transform: translateY(105vh) rotate(calc(var(--rot) + 400deg)); } }
</style>
