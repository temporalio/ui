<script lang="ts">
  import type { Snippet } from 'svelte';

  import {
    COMPUTE_PROVIDERS,
    type ComputeProviderValue,
  } from './compute-providers';
  import {
    type ComputeRegion,
    type PreviewFields,
    regionPreview,
  } from './multi-region';

  import CloudRunLatencyNotice from './cloud-run-latency-notice.svelte';
  import FailoverPreview from './failover-preview.svelte';
  import RegionBlock from './region-block.svelte';
  import RegionsHeading from './regions-heading.svelte';

  interface Props {
    provider: ComputeProviderValue;
    values: PreviewFields;
    regions?: readonly ComputeRegion[];
    namespace: string;
    deploymentName?: string;
    buildId?: string;
    serverError?: string;
    latencyNotice?: boolean;
    fields: Snippet;
  }

  let {
    provider,
    values,
    regions,
    namespace,
    deploymentName,
    buildId,
    serverError,
    latencyNotice = false,
    fields,
  }: Props = $props();

  const region = $derived(regions?.[0]);
  const ProviderSection = $derived(COMPUTE_PROVIDERS[provider]?.section);
</script>

{#if ProviderSection}
  <ProviderSection {region} {serverError} {fields} />
{:else}
  {#if region}
    <RegionsHeading regions={[region]} />
    <FailoverPreview
      {namespace}
      {provider}
      regions={[regionPreview(region, provider, values)]}
      {deploymentName}
      {buildId}
    />
  {/if}
  {#if latencyNotice}
    <CloudRunLatencyNotice {provider} class="mb-4" />
  {/if}
  <RegionBlock {region}>
    {@render fields()}
  </RegionBlock>
{/if}
