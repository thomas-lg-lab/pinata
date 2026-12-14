<script lang="ts">
  import { httpUrl } from '../lib/url'
  import { t } from '../lib/person.svelte'
  import { savedToken } from '../lib/myrsvp'
  import { href } from '../lib/router.svelte'
  import type { SiteConfig } from '../lib/types'
  import { g, guestLang } from '../i18n/index.svelte'
  import { visibleBlocks } from '../lib/layout'
  import type { Snippet } from 'svelte'

  let { c }: { c: SiteConfig } = $props()

  const start = $derived(c.eventDate ? new Date(c.eventDate) : null)
  const hasDate = $derived(!!start && !Number.isNaN(start.getTime()))
  const googleUrl = $derived.by(() => {
    if (!hasDate || !start) return ''
    const end = new Date(start.getTime() + 7 * 3600000)
    const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: t('calendar.summary'),
      dates: `${stamp(start)}/${stamp(end)}`,
      location: [c.venueName, c.address, c.city].filter((v) => v.trim()).join(', '),
    })
    return `https://calendar.google.com/calendar/render?${params}`
  })
  const token = savedToken()

  const people = $derived(c.contacts.filter((x) => x.name.trim() || x.phone.trim()))
  const items = $derived(c.infoItems.filter((i) => i.title.trim() || i.text.trim()))
  const blocks: Record<string, Snippet> = { when, where, dressCode, program, goodToKnow, contacts, rsvp }
</script>

<div class="page">
  <h1>{g('infos.title')}</h1>
  <p>{g('infos.lead')}</p>

  {#each visibleBlocks(c, 'infos') as id (id)}{@render blocks[id]?.()}{/each}
</div>

{#snippet when()}
  <section class="card">
    <h2 class="label">{g('common.when')}</h2>
    <p class="big">{c.dateLabel}</p>
    <p>{c.endLabel.trim() ? g('infos.hours', { start: c.startLabel, end: c.endLabel }) : g('infos.from', { start: c.startLabel })}</p>
    {#if hasDate}
      <p class="cal">
        <a class="link" href="/api/party/calendar.ics?lang={guestLang()}">{g('infos.addToCalendar')}</a>
        <a class="link" href={googleUrl} target="_blank" rel="noopener">{g('infos.googleCalendar')}</a>
      </p>
    {/if}
  </section>
{/snippet}
{#snippet where()}
  <section class="card">
    <h2 class="label">{g('common.where')}</h2>
    {#if c.venueName}<p class="big">{c.venueName}</p>{/if}
    {#if c.address || c.city}<p>{c.address}{#if c.address && c.city}<br />{/if}{c.city}</p>{/if}
    <div class="two">
      {#if httpUrl(c.mapsUrl)}<a class="btn sun" href={httpUrl(c.mapsUrl)} target="_blank" rel="noopener noreferrer">Google Maps</a>{/if}
      {#if httpUrl(c.wazeUrl)}<a class="btn" href={httpUrl(c.wazeUrl)} target="_blank" rel="noopener noreferrer">Waze</a>{/if}
    </div>
  </section>
{/snippet}
{#snippet dressCode()}
  {#if c.dressCode.trim() || c.dressCodeText.trim()}
    <section class="card sun">
      <h2 class="label">{g('common.dressCode')}</h2>
      {#if c.dressCode.trim()}<p class="big">{c.dressCode}</p>{/if}
      {#if c.dressCodeText.trim()}<p>{c.dressCodeText}</p>{/if}
    </section>
  {/if}
{/snippet}
{#snippet program()}
  {#if c.program.length}
    <section class="card">
      <h2>{g('infos.program')}</h2>
      <ol class="program">
        {#each c.program as item}
          <li><span class="time">{item.time}</span><span>{item.label}</span></li>
        {/each}
      </ol>
    </section>
  {/if}
{/snippet}
{#snippet goodToKnow()}
  {#if items.length}
    <section class="card">
      <h2>{g('infos.goodToKnow')}</h2>
      <dl class="items">
        {#each items as item}
          <div>{#if item.title.trim()}<dt>{item.title}</dt>{/if}<dd>{item.text}</dd></div>
        {/each}
      </dl>
    </section>
  {/if}
{/snippet}
{#snippet contacts()}
  {#if people.length}
  <section class="card night">
    <h2>{g('infos.question')}</h2>
    {#each people as contact}
      <p>
        {g('infos.contact', { name: contact.name })}
        {#if /^[+\d][\d .]{5,}$/.test(contact.phone)}<a href="tel:{contact.phone.replace(/\s/g, '')}">{contact.phone}</a>{:else}{contact.phone}{/if}
        {#if contact.note}({contact.note}){/if}
      </p>
    {/each}
  </section>
  {/if}
{/snippet}
{#snippet rsvp()}
  <a class="btn cta" href={href(token ? 'reply/' + token : 'reply')}>{token ? g('home.editReply') : g('common.rsvp')}</a>
{/snippet}

<style>
  h1 { font-size: 44px; }
  .two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .two:empty { display: none; }
  .link { font-weight: 700; min-height: 44px; display: inline-flex; align-items: center; }
  .program { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 12px; }
  .program li { display: flex; gap: 12px; }
  .cal { display: flex; flex-wrap: wrap; gap: 6px 16px; margin: 4px 0 0; }
  .items { margin: 0; display: flex; flex-direction: column; gap: 12px; }
  .items dt { font-weight: 800; }
  .items dd { margin: 2px 0 0; white-space: pre-line; }
  .time { flex: none; width: 72px; font-weight: 700; }
</style>
