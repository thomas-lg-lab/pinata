<script lang="ts">
  import Face from './Face.svelte'

  let { active, ondone }: { active: boolean; ondone: () => void } = $props()

  const heads = Array.from({ length: 24 }, () => ({
    left: Math.random() * 100,
    delay: Math.random() * 1.2,
    duration: 1.8 + Math.random() * 1.4,
    size: 40 + Math.round(Math.random() * 50),
    spin: Math.random() > 0.5 ? 1 : -1,
  }))

  $effect(() => {
    if (!active) return
    const t = setTimeout(ondone, 3600)
    return () => clearTimeout(t)
  })
</script>

{#if active}
  <div class="rain" aria-hidden="true">
    {#each heads as h}
      <div class="drop" style:left="{h.left}%" style:animation-delay="{h.delay}s" style:animation-duration="{h.duration}s" style:--spin={h.spin}>
        <Face size={h.size} label="" />
      </div>
    {/each}
  </div>
{/if}

<style>
  .rain { position: fixed; inset: 0; pointer-events: none; overflow: hidden; z-index: 50; }
  .drop { position: absolute; top: -120px; animation-name: fall; animation-timing-function: ease-in; animation-fill-mode: forwards; }
  @keyframes fall {
    to { transform: translateY(calc(100vh + 160px)) rotate(calc(var(--spin) * 540deg)); }
  }
</style>
