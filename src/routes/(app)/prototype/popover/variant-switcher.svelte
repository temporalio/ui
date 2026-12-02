<!-- PROTOTYPE (throwaway, do not merge) -->
<script lang="ts">
  import { DEV as dev } from 'esm-env';

  import { goto } from '$app/navigation';
  import { page } from '$app/state';

  import { toVariantKey, variantKeys, variants } from './recipes';

  const current = $derived(toVariantKey(page.url.searchParams.get('variant')));

  const go = (step: number) => {
    const index = variantKeys.indexOf(current);
    const next =
      variantKeys[(index + step + variantKeys.length) % variantKeys.length];
    const url = new URL(page.url);
    url.searchParams.set('variant', next);
    goto(url, { replaceState: true, noScroll: true, keepFocus: true });
  };

  const onKeydown = (event: KeyboardEvent) => {
    if (event.defaultPrevented) {
      return;
    }
    const target = event.target as HTMLElement;
    if (
      target.closest('input, textarea, [contenteditable], [popover], [role]')
    ) {
      return;
    }
    if (event.key === 'ArrowLeft') {
      go(-1);
    }
    if (event.key === 'ArrowRight') {
      go(1);
    }
  };
</script>

<svelte:window onkeydown={onKeydown} />

{#if dev}
  <div
    class="ring-fuchsia-500 fixed bottom-4 left-1/2 z-[100] flex -translate-x-1/2 items-center gap-3 rounded-full bg-black px-4 py-2 font-mono text-sm text-white shadow-xl ring-2"
  >
    <button type="button" aria-label="Previous variant" onclick={() => go(-1)}>
      ←
    </button>
    <span>PROTOTYPE {current} ({variants[current].name})</span>
    <button type="button" aria-label="Next variant" onclick={() => go(1)}>
      →
    </button>
  </div>
{/if}
