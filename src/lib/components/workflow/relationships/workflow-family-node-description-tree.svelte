<script lang="ts">
  import type { RootNode } from '$lib/services/workflow-service';
  import type {
    WorkflowExecution,
    WorkflowExecutionIdentity,
  } from '$lib/types/workflows';

  import WorkflowFamilyNodeDescription from './workflow-family-node-description.svelte';

  type Props = {
    workflowExecutionIdentity: WorkflowExecutionIdentity;
    root: RootNode;
    expandAll: boolean;
    onNodeClick: (node: RootNode, generation: number) => void;
    activeWorkflow?: WorkflowExecution | undefined;
    generation?: number;
    openRuns: Map<number, string>;
  };

  let {
    workflowExecutionIdentity,
    root,
    expandAll,
    onNodeClick,
    activeWorkflow = undefined,
    generation = 1,
    openRuns,
  }: Props = $props();
</script>

{#each root?.children as child, index}
  <WorkflowFamilyNodeDescription
    root={child}
    {workflowExecutionIdentity}
    lastChild={index === root.children.length - 1}
    {expandAll}
    {onNodeClick}
    {activeWorkflow}
    {generation}
    {openRuns}
  />
{/each}
