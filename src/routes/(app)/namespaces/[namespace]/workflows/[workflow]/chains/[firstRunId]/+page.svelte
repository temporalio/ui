<script lang="ts">
  import { page } from '$app/state';

  import type { PageProps } from './$types';

  import PageTitle from '$lib/components/page-title.svelte';
  import { WorkflowExecutionChain } from '$lib/pages/workflow-execution-chain';

  let { params }: PageProps = $props();

  const namespace = $derived(params.namespace);
  const workflowId = $derived(params.workflow);
  const firstRunId = $derived(params.firstRunId);
</script>

<PageTitle
  title="Workflow Execution Chain | {workflowId}"
  url={page.url.href}
/>

<WorkflowExecutionChain {namespace} {workflowId} {firstRunId} />
