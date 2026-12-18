<script lang="ts">
  import { untrack } from 'svelte';

  import { fetchRawEvents } from '$lib/services/events-service';
  import { fetchWorkflow } from '$lib/services/workflow-service';
  import type { WorkflowExecution } from '$lib/types/workflows';

  import { createLoadedTimelineRun } from '../source/timeline-run';
  import { TimelineSource } from '../source/timeline-source.svelte';
  import TimelineGraph from '../timeline-graph.svelte';

  interface Props {
    namespace: string;
    workflowId?: string | null;
    runId?: string | null;
    eventCount?: number;
    viewportHeight?: number;
    onLoad?: () => void;
    class?: string;
  }

  let {
    namespace,
    workflowId,
    runId = '',
    eventCount = 0,
    viewportHeight = 360,
    onLoad = () => {},
    class: className = '',
  }: Props = $props();

  let snapshot = $state<{
    workflow: WorkflowExecution;
    source: TimelineSource;
    namespace: string;
  }>();

  const getWorkflowAndEventHistory = async () => {
    if (!workflowId || !runId) return;

    const executionNamespace = namespace;
    const [{ workflow }, events] = await Promise.all([
      fetchWorkflow({ namespace, workflowId, runId }),
      fetchRawEvents({ namespace, workflowId, runId, sort: 'ascending' }),
    ]);
    if (!workflow) return;

    const run = createLoadedTimelineRun({
      workflow,
      identity: {
        namespace: executionNamespace,
        workflowId: workflow.id,
        runId: workflow.runId,
      },
      events,
    });
    return {
      namespace: executionNamespace,
      workflow,
      source: new TimelineSource({ getRuns: () => [run] }),
    };
  };

  const fetchKey = $derived(
    `${namespace}|${workflowId}|${runId}|${eventCount}`,
  );

  $effect(() => {
    void fetchKey;
    let cancelled = false;
    untrack(() => getWorkflowAndEventHistory())
      .catch(() => undefined)
      .then((next) => {
        if (cancelled) return;
        snapshot = next;
        onLoad();
      });
    return () => {
      cancelled = true;
    };
  });
</script>

{#if snapshot}
  <!-- Bounded scroll box for the child-workflow mini-timeline; the graph
       virtualizes against this scroll parent (our TimelineGraph takes no
       viewportHeight prop). -->
  <div
    class="cursor-pointer overflow-auto {className}"
    style:max-height="{viewportHeight}px"
  >
    {#key JSON.stringify( [snapshot.namespace, snapshot.workflow.id, snapshot.workflow.runId], )}
      <TimelineGraph source={snapshot.source} readOnly />
    {/key}
  </div>
{/if}
