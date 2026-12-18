<script lang="ts">
  import { page } from '$app/state';

  import type { PageProps } from './$types';

  import PageTitle from '$lib/components/page-title.svelte';
  import StandaloneNexusOperationDetails from '$lib/pages/standalone-nexus-operation-details.svelte';

  let { params }: PageProps = $props();

  const operationId = $derived(params.operationId);
  const namespace = $derived(params.namespace);
</script>

<PageTitle
  title="Nexus Operation Execution Details | {operationId}"
  url={page.url.href}
/>

<StandaloneNexusOperationDetails {namespace} />
