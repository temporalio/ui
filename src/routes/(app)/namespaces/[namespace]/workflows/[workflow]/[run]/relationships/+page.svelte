<script lang="ts">
  import { page } from '$app/state';

  import type { PageProps } from './$types';

  import PageTitle from '$lib/components/page-title.svelte';
  import WorkflowRelationships from '$lib/components/workflow/workflow-relationships.svelte';
  import { translate } from '$lib/i18n/translate';
  import type { WorkflowExecutionIdentity } from '$lib/types/workflows';

  let { params }: PageProps = $props();

  const workflow = $derived(params.workflow);
  const workflowExecutionIdentity: WorkflowExecutionIdentity = $derived({
    namespace: params.namespace,
    workflowId: params.workflow,
    runId: params.run,
  });
</script>

<PageTitle
  title={`${translate('workflows.relationships')} | ${workflow}`}
  url={page.url.href}
/>
<WorkflowRelationships {workflowExecutionIdentity} />
