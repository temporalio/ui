<script lang="ts">
  import type { ComponentProps } from 'svelte';

  import type { RegionComputeValues } from './shared';

  import ComputeProviderPerRegion from './compute-provider-per-region.svelte';

  let props: Omit<
    ComponentProps<typeof ComputeProviderPerRegion>,
    'regionValues'
  > = $props();

  let regionValues = $state<RegionComputeValues[]>([]);
</script>

<ComputeProviderPerRegion {...props} bind:regionValues />
<pre data-testid="region-values">{JSON.stringify(regionValues)}</pre>
