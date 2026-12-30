<script lang="ts">
  import { a } from '../i18n/index.svelte'
  import type { Save } from './save.svelte'

  let { save, onclick, small = false, disabled = false }: { save: Save; onclick: () => void; small?: boolean; disabled?: boolean } = $props()
</script>

<button class={['btn sun', { small }]} type="button" {onclick} disabled={save.saving || disabled}>{save.saving ? a('common.saving') : save.saved ? a('common.savedShort') : a('common.save')}</button>
