<script lang="ts">
  import { LOCALES, type Locale } from '../i18n/index.svelte'

  type Owner = { tr?: Partial<Record<Locale, Record<string, unknown>>> }

  /**
   * The translation of one text, written into `owner.tr[lang][key]` (or its `index` slot for a list); left empty, guests read the main value,
   * which is why it is the placeholder.
   */
  let { owner, key, lang, main = '', index, lines = false, multiline = false, maxlength, label }: {
    owner: Owner
    key: string
    lang: Locale
    main?: string
    index?: number
    lines?: boolean
    multiline?: boolean
    maxlength?: number
    label: string
  } = $props()

  const stored = $derived(owner.tr?.[lang]?.[key])
  const value = $derived(
    lines ? ((stored as string[] | undefined) ?? []).join('\n') : index !== undefined ? ((stored as string[] | undefined)?.[index] ?? '') : ((stored as string | undefined) ?? ''),
  )

  function set(next: string) {
    owner.tr ??= {}
    const texts = (owner.tr[lang] ??= {})
    if (lines) {
      texts[key] = next.split('\n')
    } else if (index !== undefined) {
      const list = [...((texts[key] as string[] | undefined) ?? [])]
      list[index] = next
      texts[key] = Array.from(list, (v) => v ?? '')
    } else if (next) {
      texts[key] = next
    } else {
      delete texts[key]
    }
  }
</script>

<span class={['tr', { multi: multiline || lines }]}>
  <span class="badge" lang={lang} title={LOCALES[lang].label} aria-hidden="true">{lang.toUpperCase()}</span>
  {#if multiline || lines}
    <textarea rows={lines ? 4 : 2} {maxlength} lang={lang} aria-label="{label} ({LOCALES[lang].label})" placeholder={main} {value} oninput={(e) => set(e.currentTarget.value)}></textarea>
  {:else}
    <input type="text" {maxlength} lang={lang} aria-label="{label} ({LOCALES[lang].label})" placeholder={main} {value} oninput={(e) => set(e.currentTarget.value)} />
  {/if}
</span>

<style>
  .tr { display: flex; align-items: center; gap: 6px; min-width: 0; }
  .tr.multi { align-items: flex-start; }
  .badge { flex: none; min-width: 30px; padding: 2px 6px; border-radius: 8px; border: 2px solid var(--ink); background: var(--lilac-2, var(--lilac)); font-size: 11px; font-weight: 800; text-align: center; letter-spacing: 0.5px; }
  .tr.multi .badge { margin-top: 10px; }
  input, textarea { flex: 1; min-width: 0; width: auto; border-style: dashed; font-size: 14px; }
</style>
