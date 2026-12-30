<script lang="ts">
  import { access, enterCode, openSite } from '../lib/access.svelte'
  import { loadSite } from '../lib/site.svelte'
  import { t } from '../lib/texts'
  import { DEFAULT_THEME } from '../lib/theme'
  import { applyTheme } from '../lib/applyTheme'
  import { errorMessage } from '../lib/errors'
  import { g, guestLang } from '../i18n/index.svelte'
  import GuestLang from '../components/GuestLang.svelte'

  let { preview = false }: { preview?: boolean } = $props()

  const title = $derived(preview ? t('gate.title') : access.info?.gate[guestLang()]?.title)
  const text = $derived(preview ? t('gate.text') : access.info?.gate[guestLang()]?.text)
  const closed = $derived(!preview && !!access.info?.closed)

  const COLORS = ['var(--sun)', 'var(--pink)', 'var(--ink)', 'var(--lilac-3)', 'var(--white)', 'var(--plum)']

  let code = $state('')
  let error = $state<{ text: string; lang: string } | null>(null)
  // The server wrote the error in the language of the attempt: after a switch it would read in the wrong one.
  const shownError = $derived(error?.lang === guestLang() ? error.text : '')
  let busy = $state(false)
  let shake = $state(false)
  let field = $state<HTMLInputElement>()
  let denyTimer: ReturnType<typeof setTimeout> | undefined
  let opening = $state(false)

  const burst = Array.from({ length: 70 }, (_, i) => {
    const angle = Math.random() * Math.PI * 2
    const dist = 120 + Math.random() * 380
    return {
      dx: Math.cos(angle) * dist,
      dy: Math.sin(angle) * dist - 120,
      rot: Math.random() * 720 - 360,
      delay: Math.random() * 0.15,
      color: COLORS[i % COLORS.length],
      round: i % 3 === 0,
    }
  })

  $effect(() => {
    const info = access.info
    if (info && !preview) applyTheme({ ...DEFAULT_THEME, ...info.theme }, '', title)
  })

  async function submit(e: SubmitEvent) {
    e.preventDefault()
    if (!code.trim() || opening || preview || busy) return
    busy = true
    error = null
    try {
      await enterCode(code)
      const site = loadSite()
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        await site
        openSite()
        return
      }
      opening = true
      await Promise.all([site, new Promise((r) => setTimeout(r, 1600))])
      openSite()
    } catch (err) {
      opening = false
      error = { text: errorMessage(err), lang: guestLang() }
      shake = false
      clearTimeout(denyTimer)
      requestAnimationFrame(() => (shake = true))
      denyTimer = setTimeout(() => (shake = false), 700)
      field?.select()
    } finally {
      busy = false
    }
  }
</script>

<main class={['gate', { opening }]}>
  {#if !preview}<div class="lang-corner"><GuestLang /></div>{/if}
  <form class={['card', { shake }]} onsubmit={submit}>
    <span class="lock" aria-hidden="true">{opening ? '🔓' : shake ? '🙅' : '🔐'}</span>
    <h1>{title}</h1>
    <p>{text}</p>
    {#if !closed}
      <label class="field">{g('gate.code')}
        <input type="text" bind:this={field} bind:value={code} autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="60" aria-invalid={shownError ? 'true' : undefined} aria-describedby={shownError ? 'gate-error' : undefined} />
      </label>
      {#if shownError}<p class="error" id="gate-error" role="alert">{shownError}</p>{/if}
      <button class="btn cta" type="submit" aria-disabled={busy ? 'true' : undefined}>{opening ? g('gate.opening') : busy ? g('gate.checking') : g('gate.enter')}</button>
    {/if}
  </form>
  {#if opening}
    <div class="burst" aria-hidden="true">
      {#each burst as p}
        <span class={{ round: p.round }} style:background={p.color} style:--dx="{p.dx}px" style:--dy="{p.dy}px" style:--rot="{p.rot}deg" style:animation-delay="{p.delay}s"></span>
      {/each}
    </div>
  {/if}
</main>

<style>
  .gate { min-height: 100dvh; display: grid; place-items: center; padding: 24px 18px; overflow: hidden; position: relative; }
  .gate > * { grid-area: 1 / 1; }
  .lang-corner { position: absolute; top: 16px; right: 18px; }
  form { width: min(420px, 100%); display: flex; flex-direction: column; gap: 14px; text-align: center; }
  .lock { font-size: 44px; }
  h1 { font-size: 34px; line-height: 1.05; }
  .field { text-align: left; }
  input { font-size: 20px; text-align: center; letter-spacing: 0.08em; }
  .shake { animation: shake 0.45s cubic-bezier(0.36, 0.07, 0.19, 0.97); }
  @keyframes shake {
    15% { transform: translateX(-12px) rotate(-2deg); }
    30% { transform: translateX(10px) rotate(1.5deg); }
    45% { transform: translateX(-8px) rotate(-1deg); }
    60% { transform: translateX(6px); }
    75% { transform: translateX(-3px); }
  }
  .shake .lock { display: inline-block; animation: nope 0.45s; }
  @keyframes nope {
    0% { transform: scale(0.6); }
    40% { transform: scale(1.35); }
    100% { transform: scale(1); }
  }
  .shake input { animation: flash 0.7s; }
  @keyframes flash {
    0%, 60% { border-color: var(--red); background: color-mix(in srgb, var(--red) 12%, var(--white)); }
  }

  .opening form { animation: pop-out 0.9s 0.5s cubic-bezier(0.5, -0.4, 0.7, 0.2) forwards; }
  .opening .lock { display: inline-block; animation: wiggle 0.5s; }
  @keyframes wiggle {
    25% { transform: rotate(-18deg) scale(1.2); }
    75% { transform: rotate(14deg) scale(1.2); }
  }
  @keyframes pop-out {
    30% { transform: scale(1.06) rotate(-2deg); opacity: 1; }
    to { transform: scale(0.2) rotate(8deg); opacity: 0; }
  }

  .burst { width: 0; height: 0; place-self: center; pointer-events: none; }
  .burst span { position: absolute; width: 12px; height: 7px; border-radius: 2px; border: 1.5px solid var(--ink); opacity: 0; animation: fly 1.3s cubic-bezier(0.15, 0.7, 0.4, 1) forwards; }
  .burst span.round { width: 9px; height: 9px; border-radius: 50%; }
  @keyframes fly {
    0% { transform: translate(0, 0) rotate(0) scale(0.4); opacity: 1; }
    70% { opacity: 1; }
    100% { transform: translate(var(--dx), calc(var(--dy) + 260px)) rotate(var(--rot)) scale(1); opacity: 0; }
  }

  @media (prefers-reduced-motion: reduce) {
    .shake, .shake .lock, .opening form, .opening .lock { animation: none; }
  }
</style>
