<script lang="ts">
  import { siteImage } from '../lib/site.svelte'
  import { fill } from '../lib/texts'
  import { displayName } from '../lib/person'
  import { g } from '../i18n/index.svelte'

  let { size = 84, label = fill(g('face.label')), kind = 'face' }: { size?: number; label?: string; kind?: 'face' | 'wink' } = $props()
  const src = $derived(siteImage(kind, kind === 'face' ? '256x256f' : '512x512f'))
  let broken = $state('')
</script>

{#if src && src !== broken}
  <img {src} onerror={() => (broken = src)} alt={label} width={size} height={size} style:width="{size}px" style:height="{size}px" draggable="false" />
{:else}
  <span class="placeholder" role={label ? 'img' : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : 'true'} style:width="{size}px" style:height="{size}px" style:font-size="{Math.max(10, size / 7)}px">{displayName()}</span>
{/if}

<style>
  img { border-radius: 50%; object-fit: cover; display: block; user-select: none; -webkit-user-drag: none; }
  .placeholder {
    border-radius: 50%;
    background: var(--sun-soft);
    border: 2px solid var(--ink);
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 800;
    font-family: var(--display);
    color: var(--ink);
  }
</style>
