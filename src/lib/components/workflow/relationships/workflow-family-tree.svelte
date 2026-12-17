<script lang="ts">
  import ToggleSwitch from '$lib/holocene/toggle-switch.svelte';
  import ZoomSvg from '$lib/holocene/zoom-svg.svelte';
  import { translate } from '$lib/i18n/translate';
  import {
    fetchAllDirectWorkflows,
    type RootNode,
  } from '$lib/services/workflow-service';
  import type { WorkflowEvents } from '$lib/types/events';
  import type {
    WorkflowExecution,
    WorkflowExecutionIdentity,
  } from '$lib/types/workflows';

  import { showFullTree } from '../workflow-relationships.svelte';

  import WorkflowFamilyNodeDescription from './workflow-family-node-description.svelte';
  import WorkflowFamilyNodeTree from './workflow-family-node-tree.svelte';

  interface Props {
    root: RootNode;
    events: WorkflowEvents;
    workflowExecutionIdentity: WorkflowExecutionIdentity;
  }

  let {
    root = $bindable(),
    workflowExecutionIdentity,
    events,
  }: Props = $props();

  const namespace = $derived(workflowExecutionIdentity.namespace);

  let expandAll = $derived(!$showFullTree);
  let activeWorkflow = $state<WorkflowExecution | undefined>(undefined);
  let openRuns = $state(new Map<number, string>());

  const onExpandAll = () => {
    expandAll = !expandAll;
  };

  const onNodeClick = async (node: RootNode, generation: number) => {
    if ($showFullTree) {
      const newRuns = new Map(openRuns);
      const highestGeneration = Math.max(...Array.from(newRuns.keys()));

      if (openRuns.get(generation) === node.workflow.runId) {
        newRuns.set(generation, '');
      } else {
        newRuns.set(generation, node.workflow.runId);
      }

      if (generation < highestGeneration) {
        for (let i = generation + 1; i <= highestGeneration; i++) {
          newRuns.delete(i);
        }
      }

      openRuns = newRuns;
    } else {
      root = await fetchAllDirectWorkflows({
        namespace,
        workflow: node.workflow,
        parentWorkflowId: node.workflow?.parent?.workflowId ?? '',
        parentRunId: node.workflow?.parent?.runId ?? undefined,
      });
    }
    activeWorkflow = node.workflow;
  };
</script>

<div
  class="relationship-family-shell flex flex-col rounded-lg border border-primary bg-surface-primary"
>
  <div
    class="relative z-10 w-full overflow-hidden rounded-t-lg border-b border-primary bg-surface-primary lg:sticky lg:top-[var(--top-nav-height)]"
  >
    <ZoomSvg
      initialZoom={2}
      maxZoomOut={8}
      maxZoomIn={0.25}
      containerHeight={280}
    >
      {#snippet controls()}
        <div class="flex py-4">
          {#if $showFullTree}
            <ToggleSwitch
              label={translate('common.expand-all')}
              labelPosition="left"
              id="autorefresh"
              checked={expandAll}
              onchange={onExpandAll}
            />
          {/if}
        </div>
      {/snippet}
      {#snippet graph({ width, height, zoomLevel })}
        <WorkflowFamilyNodeTree
          {root}
          {workflowExecutionIdentity}
          {events}
          {width}
          {height}
          {zoomLevel}
          {onNodeClick}
          {expandAll}
          {openRuns}
          {activeWorkflow}
        />
      {/snippet}
    </ZoomSvg>
  </div>
  <div
    class="relationship-family-list flex h-auto w-full flex-col overflow-auto rounded-b-lg bg-surface-secondary text-base text-primary"
  >
    <WorkflowFamilyNodeDescription
      {root}
      {workflowExecutionIdentity}
      {expandAll}
      {onNodeClick}
      {activeWorkflow}
      {openRuns}
    />
  </div>
</div>

<style lang="postcss">
  .relationship-family-list {
    container-type: inline-size;
  }

  @supports (overflow: clip) {
    .relationship-family-shell {
      overflow: clip;
    }
  }
</style>
