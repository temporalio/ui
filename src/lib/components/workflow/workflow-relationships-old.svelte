<script lang="ts">
  import { page } from '$app/state';

  import { fetchAllChildWorkflows } from '$lib/services/workflow-service';
  import { workflowRun } from '$lib/stores/workflow-run';
  import type { WorkflowEvents } from '$lib/types/events';
  import type { WorkflowExecutionIdentity } from '$lib/types/workflows';
  import { getWorkflowRelationships } from '$lib/utilities/get-workflow-relationships';

  import ChildWorkflowsTable from './child-workflows-table.svelte';
  import FirstPreviousNextWorkflowTable from './first-previous-next-workflow-table.svelte';
  import LiveChildWorkflowsTable from './live-child-workflows-table.svelte';
  import ParentWorkflowTable from './parent-workflow-table.svelte';
  import SchedulerTable from './scheduler-table.svelte';

  interface Props {
    workflowExecutionIdentity: WorkflowExecutionIdentity;
    events: WorkflowEvents;
  }

  let { workflowExecutionIdentity, events }: Props = $props();

  const { namespace, workflowId, runId } = $derived(workflowExecutionIdentity);
  const workflow = $derived($workflowRun.workflow);

  const workflowRelationships = $derived(
    getWorkflowRelationships(workflow, events, page.data.namespace),
  );

  const hasChildren = $derived(workflowRelationships.hasChildren);
  const firstRunId = $derived(workflowRelationships.firstRunId);
  const isFirstRun = $derived(workflowRelationships.isFirstRun);
  const parent = $derived(workflowRelationships.parent);
  const parentNamespaceName = $derived(
    workflowRelationships.parentNamespaceName,
  );
  const children = $derived(workflowRelationships.children);
  const nextRunId = $derived(workflowRelationships.nextRunId);
  const previousRunId = $derived(workflowRelationships.previousRunId);
  const scheduleId = $derived(workflowRelationships.scheduleId);
</script>

<div class="flex flex-col gap-4 px-4 py-4 xl:px-8">
  <div class="flex w-full flex-wrap gap-4">
    {#if scheduleId}
      <SchedulerTable {scheduleId} {namespace} />
    {/if}
    {#if parent}
      <ParentWorkflowTable {parent} {parentNamespaceName} {namespace} />
    {/if}
    {#if (!isFirstRun && firstRunId) || previousRunId || nextRunId}
      <FirstPreviousNextWorkflowTable
        first={isFirstRun ? '' : (firstRunId ?? '')}
        previous={previousRunId ?? ''}
        next={nextRunId ?? ''}
        workflow={workflowId}
        {namespace}
      />
    {/if}
  </div>
  {#await fetchAllChildWorkflows(namespace, workflowId, runId) then liveChildren}
    {#if liveChildren.length}
      <LiveChildWorkflowsTable {namespace} children={liveChildren} />
    {:else if hasChildren}
      <ChildWorkflowsTable
        {children}
        pendingChildren={workflow?.pendingChildren}
        {namespace}
      />
    {/if}
  {/await}
</div>
