<script lang="ts">
  import { takeFocus } from '../lib/focus'
  import { pb } from '../lib/pb'
  import { errorMessage } from '../lib/errors'
  import { g } from '../i18n/index.svelte'

  let { game, score, onsaved }: { game: 'bonk' | 'catch'; score: number; onsaved: () => void } = $props()

  const KEY = 'party.player'
  let name = $state(readName())

  function readName(): string {
    try {
      return localStorage.getItem(KEY) ?? ''
    } catch {
      return ''
    }
  }
  let saving = $state(false)
  let saved = $state(false)
  let error = $state('')

  async function save(e: SubmitEvent) {
    e.preventDefault()
    if (!name.trim()) return
    saving = true
    error = ''
    try {
      await pb.collection('scores').create({ game, name: name.trim(), score })
      try {
        localStorage.setItem(KEY, name.trim())
      } catch {
        /* private mode: the name is just not remembered */
      }
      saved = true
      onsaved()
    } catch (err) {
      error = errorMessage(err)
    } finally {
      saving = false
    }
  }
</script>

<p role="status" class={{ 'sr-only': !saved }}>{#if saved}<strong tabindex="-1" {@attach takeFocus}>{g('score.saved')}</strong>{/if}</p>
{#if !saved}
  <form onsubmit={save}>
    <label class="field">{g('score.name')}<input type="text" maxlength="24" bind:value={name} /></label>
    {#if error}<p class="err" role="alert">{error}</p>{/if}
    <button class="btn sun" type="submit" disabled={saving || !name.trim()}>{g('score.save')}</button>
  </form>
{/if}

<style>
  form { display: flex; flex-direction: column; gap: 10px; width: 100%; }
  .err { color: var(--sun); font-weight: 700; }
</style>
