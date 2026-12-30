<script lang="ts">
  import { copyText } from '../lib/clipboard'
  import { accessSettings, loadChecks, blocking, type Access, type Check } from '../lib/readiness'
  import { config } from '../lib/site.svelte'
  import { isOrganizer, pb } from '../lib/pb'
  import { errorMessage } from '../lib/errors'
  import { notify } from '../lib/notify.svelte'
  import { href } from '../lib/router.svelte'
  import { a, gIn, defaultLang, type Locale } from '../i18n/index.svelte'

  let { onblocking }: { onblocking?: (n: number) => void } = $props()

  let checks = $state<Check[] | null>(null)
  let access = $state<Access | null>(null)
  const code = $derived(access?.code ?? '')
  let opening = $state(false)
  let message = $state('')
  let written = ''
  let messageLang = $state<Locale>(defaultLang())
  const offered = $derived(config()?.langs ?? [])
  let copied = $state(false)
  let error = $state('')

  const url = `${location.origin}${location.pathname}`
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) || location.hostname.endsWith('.localhost')

  async function refresh() {
    try {
      const [list, settings] = await Promise.all([loadChecks(), accessSettings()])
      checks = list
      error = ''
      onblocking?.(blocking(list))
      const codeChanged = settings.code !== code
      access = settings
      if (!message || codeChanged) write(messageLang, true)
    } catch (err) {
      checks = null
      error = isOrganizer() ? errorMessage(err) : a('ready.signedOut')
    }
  }
  void refresh()

  function write(lang: Locale, force = false) {
    if (!force && message !== written && !confirm(a('ready.shareLangConfirm'))) return
    const c = config()
    messageLang = lang
    message = written = gIn(lang, 'invite.message', { name: c?.person.name || '[?]', age: c?.person.age || '[?]', url, code })
  }

  const todo = $derived(checks?.filter((x) => !x.ok && x.level === 'required') ?? [])
  const advised = $derived(checks?.filter((x) => !x.ok && x.level === 'recommended') ?? [])
  const done = $derived(checks?.filter((x) => x.ok) ?? [])
  const total = $derived(checks?.length ?? 0)

  async function open() {
    if (!access?.id) return
    if (todo.length > 1 && !confirm(a('ready.openConfirm'))) return
    opening = true
    try {
      await pb.collection('access').update(access.id, { published: true })
      notify(a('access.opened'))
      await refresh()
    } catch (err) {
      error = errorMessage(err)
    } finally {
      opening = false
    }
  }

  async function copy() {
    if (!(await copyText(message))) return
    copied = true
    setTimeout(() => (copied = false), 2500)
  }
</script>

{#snippet item(x: Check)}
  <li class="item {x.ok ? 'ok' : x.level}">
    <span class="mark" aria-hidden="true">{x.ok ? '✓' : x.level === 'required' ? '✕' : '!'}</span>
    <span class="body">
      <strong>{x.title}</strong>
      <span class="detail">{x.detail}</span>
    </span>
    {#if !x.ok && x.id === 'published' && access?.id}
      <button class="btn small sun" type="button" onclick={open} disabled={opening}>{a('ready.open')}</button>
    {:else if !x.ok}<a class="btn small" href={href('backstage/' + x.tab)}>{a('ready.fix')} →</a>{/if}
  </li>
{/snippet}

<div class="head">
  <h1>{a('ready.title')}</h1>
  <button class="btn small" type="button" onclick={refresh}>{a('ready.refresh')}</button>
</div>
<p class="muted">{a('ready.intro')}</p>
{#if error}<p class="error" role="alert">{error}</p>{/if}

{#if checks}
  <section class={['card summary', { good: todo.length === 0 }]}>
    <p class="verdict">{todo.length === 0 ? a('ready.allGood') : a('ready.blocking', { n: todo.length })}</p>
    <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax={total} aria-valuenow={done.length} aria-label={a('ready.progress', { done: done.length, total })}>
      <span style="width: {total ? (done.length / total) * 100 : 0}%"></span>
    </div>
    <p class="count">{a('ready.progress', { done: done.length, total })}</p>
  </section>

  {#if todo.length}
    <h2>{a('ready.groupRequired')}</h2>
    <ul class="list">{#each todo as x (x.id)}{@render item(x)}{/each}</ul>
  {/if}
  {#if advised.length}
    <h2>{a('ready.groupRecommended')}</h2>
    <ul class="list">{#each advised as x (x.id)}{@render item(x)}{/each}</ul>
  {/if}
  {#if done.length}
    <details class="done">
      <summary><h2>{a('ready.groupDone')} ({done.length})</h2></summary>
      <ul class="list">{#each done as x (x.id)}{@render item(x)}{/each}</ul>
    </details>
  {/if}

  <section class="card share">
    <h2>{a('ready.shareTitle')}</h2>
    <p class="muted">{a('ready.shareHelp')}</p>
    {#if local}<p class="warn">{a('ready.localWarning')}</p>{/if}
    {#if offered.length > 1}
      <div class="langs" role="group" aria-label={a('ready.shareLang')}>
        {#each offered as l}<button type="button" class="chip" aria-pressed={messageLang === l} onclick={() => write(l)}>{a(`langName.${l}`)}</button>{/each}
      </div>
    {/if}
    <textarea rows="4" bind:value={message} lang={messageLang} aria-label={a('ready.shareTitle')}></textarea>
    <div class="acts">
      <button class="btn sun" type="button" onclick={copy}>{a('ready.copy')}</button>
      <span role="status" class={{ 'sr-only': !copied }}>{#if copied}<strong>{a('ready.copied')}</strong>{/if}</span>
    </div>
  </section>
{/if}

<style>
  .langs { display: flex; gap: 6px; flex-wrap: wrap; }
  .head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
  h1 { font-size: 36px; }
  h2 { font-size: 19px; margin: 18px 0 8px; }
  .summary { border-color: var(--pink); }
  .summary.good { background: var(--sun-soft); }
  .verdict { font-family: var(--display); font-weight: 800; font-size: 20px; margin: 0; }
  .bar { height: 14px; border: 2px solid var(--ink); border-radius: 999px; background: var(--white); overflow: hidden; }
  .bar span { display: block; height: 100%; background: var(--sun); transition: width 0.3s; }
  .count { margin: 0; font-size: 13px; color: var(--ink-soft); }
  .list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
  .item { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border: 2px solid var(--ink); border-radius: 14px; background: var(--white); }
  .item.recommended { border-style: dashed; }
  .item.ok { background: transparent; border-color: var(--lilac-3); }
  .mark { flex: none; width: 30px; height: 30px; border-radius: 50%; border: 2px solid var(--ink); display: flex; align-items: center; justify-content: center; font-weight: 800; }
  .required .mark { background: var(--red); color: var(--white); }
  .recommended .mark { background: var(--sun); }
  .ok .mark { background: var(--lilac-2); }
  .body { flex: 1; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .detail { font-size: 14px; color: var(--ink-soft); overflow-wrap: anywhere; }
  .done summary { cursor: pointer; list-style: none; }
  .done summary h2 { display: inline; }
  .done summary::before { content: '▸ '; font-weight: 800; }
  .done[open] summary::before { content: '▾ '; }
  .share { margin-top: 24px; }
  .share textarea { width: 100%; box-sizing: border-box; }
  .warn { margin: 0; padding: 8px 12px; border-radius: 10px; background: var(--sun-soft); border: 2px dashed var(--ink); font-size: 14px; }
  .acts { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
  @media (prefers-reduced-motion: reduce) { .bar span { transition: none; } }
</style>
