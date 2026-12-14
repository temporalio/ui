<script lang="ts">
  import { untrack } from 'svelte';

  import { groupEvents } from '$lib/models/event-groups';
  import { fetchAllEvents } from '$lib/services/events-service';
  import { fetchWorkflow } from '$lib/services/workflow-service';
  import type { WorkflowExecution } from '$lib/types/workflows';
  import { getValidTimeMs } from '$lib/utilities/format-time';

  import { createRowFactory, type TimelineRow } from './rows/timeline-row';
  import { createLoadedTimelineRun } from './rows/timeline-run';

  import { TimelineSource } from './rows/timeline-source.svelte';
  import TimelineGraph from './timeline-graph.svelte';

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
    rows: TimelineRow[];
    source: TimelineSource;
    namespace: string;
  }>();

  const getWorkflowAndEventHistory = async () => {
    if (!workflowId || !runId) return;

    const executionNamespace = namespace;
    const [{ workflow }, history] = await Promise.all([
      fetchWorkflow({ namespace, workflowId, runId }),
      fetchAllEvents({ namespace, workflowId, runId }),
    ]);
    if (!workflow) return;

    const pendingActivities = workflow?.pendingActivities ?? [];
    const firstEventTimeMs = getValidTimeMs(history.at(0)?.eventTime);
    const lastEventTimeMs = getValidTimeMs(history.at(-1)?.eventTime);
    const latestEventTimeMs =
      firstEventTimeMs === undefined
        ? lastEventTimeMs
        : Math.max(firstEventTimeMs, lastEventTimeMs ?? firstEventTimeMs);
    const groups = groupEvents(history, 'ascending', pendingActivities);
    const run = createLoadedTimelineRun({
      workflow,
      identity: {
        namespace: executionNamespace,
        workflowId: workflow.id,
        runId: workflow.runId,
      },
      groups,
      events: history,
      latestEventTimeMs,
    });
    const { groupRow } = createRowFactory(run.runId);
    return {
      namespace: executionNamespace,
      workflow,
      rows: groups.map(groupRow),
      source: new TimelineSource({ getRuns: () => [run] }),
    };
  };

  const fetchKey = $derived(
    `${namespace}|${workflowId}|${runId}|${eventCount}`,
  );

  $effect(() => {
    void fetchKey;
    let cancelled = false;
    untrack(() => getWorkflowAndEventHistory()).then((next) => {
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
      <TimelineGraph source={snapshot.source} rows={snapshot.rows} readOnly />
    {/key}
  </div>
{/if}
