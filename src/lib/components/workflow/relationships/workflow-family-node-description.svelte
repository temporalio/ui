<script lang="ts">
  import type { RootNode } from '$lib/services/workflow-service';
  import type {
    WorkflowExecution,
    WorkflowExecutionIdentity,
  } from '$lib/types/workflows';

  import WorkflowFamilyNodeDescriptionDetails from './workflow-family-node-description-details.svelte';
  import WorkflowFamilyNodeDescriptionTree from './workflow-family-node-description-tree.svelte';

  type Props = {
    workflowExecutionIdentity: WorkflowExecutionIdentity;
    root: RootNode;
    expandAll: boolean;
    generation?: number;
    lastChild?: boolean;
    onNodeClick: (node: RootNode, generation: number) => void;
    activeWorkflow?: WorkflowExecution | undefined;
    openRuns: Map<number, string>;
  };

  let {
    workflowExecutionIdentity,
    root,
    expandAll,
    generation = 0,
    lastChild = false,
    onNodeClick,
    activeWorkflow = undefined,
    openRuns,
  }: Props = $props();

  const {
    namespace,
    workflowId: workflow,
    runId: run,
  } = $derived(workflowExecutionIdentity);
  const expanded = $derived(
    expandAll ||
      openRuns.get(generation) === root.workflow.runId ||
      generation === 0,
  );
  const isCurrent = $derived(
    root.workflow.id === workflow && root.workflow.runId === run,
  );
  const isActive = $derived(root.workflow.runId === activeWorkflow?.runId);
  const isRootWorkflow = $derived(generation === 0);

  const onClick = () => {
    onNodeClick(root, generation);
  };
</script>

<div class="relative w-full">
  <button
    class="relative flex w-full select-text {isActive &&
      'bg-interactive-primary text-white hover:bg-interactive-primary-hover focus-visible:bg-interactive-primary-hover active:bg-interactive-primary-press'} {isCurrent &&
      !isActive &&
      'bg-surface-tertiary text-primary'} items-center gap-1 px-2 py-1 lg:py-2 {!isActive &&
      'hover:bg-interactive-tertiary-hover'}"
    onclick={(e) => {
      e.stopPropagation();
      onClick();
    }}
  >
    {#if !isRootWorkflow}
      <div
        class="absolute left-0 top-0 h-[25%] w-2 border-b border-secondary lg:h-1/2"
        class:border-l={lastChild}
        class:rounded-bl={lastChild}
      ></div>
    {/if}
    <div class="flex w-full items-center gap-3 pr-2 text-sm">
      <WorkflowFamilyNodeDescriptionDetails
        workflow={root.workflow}
        {namespace}
        {isRootWorkflow}
        {isActive}
        childrenCount={root.children?.length ?? 0}
        {expanded}
      />
    </div>
  </button>
  {#if expanded}
    <div class="pl-4">
      {#if root?.children?.length}
        <WorkflowFamilyNodeDescriptionTree
          {root}
          {workflowExecutionIdentity}
          {onNodeClick}
          {expandAll}
          {activeWorkflow}
          generation={generation + 1}
          {openRuns}
        />
      {/if}
    </div>
  {/if}
  {#if !isRootWorkflow && !lastChild}
    <div class="absolute inset-y-0 left-0 border-l border-secondary"></div>
  {/if}
</div>
