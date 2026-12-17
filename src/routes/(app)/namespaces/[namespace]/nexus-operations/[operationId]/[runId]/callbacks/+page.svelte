<script lang="ts">
  import { page } from '$app/state';

  import type { PageProps } from './$types';

  import PageTitle from '$lib/components/page-title.svelte';
  import StandaloneNexusOperationCallbacks from '$lib/pages/standalone-nexus-operation-callbacks.svelte';

  let { params }: PageProps = $props();

  const operationId = $derived(params.operationId);
  const namespace = $derived(params.namespace);
</script>

<PageTitle
  title="Nexus Operation Execution Callbacks | {operationId}"
  url={page.url.href}
/>

<StandaloneNexusOperationCallbacks {namespace} />
