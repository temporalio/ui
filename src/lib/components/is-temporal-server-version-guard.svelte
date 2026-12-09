<script lang="ts">
  import type { Snippet } from 'svelte';

  import { temporalVersion } from '$lib/stores/versions';
  import { serverMeetsMinimumVersion } from '$lib/utilities/version-check';

  let {
    minimumVersion,
    children,
    fallback,
  }: {
    minimumVersion: string;
    children?: Snippet;
    fallback?: Snippet;
  } = $props();
</script>

{#if serverMeetsMinimumVersion(minimumVersion, $temporalVersion)}
  {@render children?.()}
{:else}
  {@render fallback?.()}
{/if}
