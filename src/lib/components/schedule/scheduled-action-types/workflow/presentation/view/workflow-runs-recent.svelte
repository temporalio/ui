<script lang="ts">
  import { twMerge } from 'tailwind-merge';

  import { timestamp } from '$lib/components/timestamp.svelte';
  import WorkflowStatusBadge from '$lib/components/workflow/workflow-status-badge.svelte';
  import Link from '$lib/holocene/link.svelte';
  import { translate } from '$lib/i18n/translate';
  import type { DescribeFullSchedule } from '$lib/types/schedule';
  import { routeForWorkflow } from '$lib/utilities/route-for';

  import {
    fetchRecentWorkflowRunStatuses,
    hasRunningRun,
    isSameRunList,
    nextRunningRecheckDelay,
    type RecentWorkflowRun,
    type RecentWorkflowRunEnriched,
    toRecentWorkflowRuns,
  } from './recent-runs';

  import WorkflowRunsEmpty from './workflow-runs-empty.svelte';

  interface Props {
    class?: string;
    namespace: string;
    schedule: DescribeFullSchedule;
    openBackfillConfirmationModal: () => void;
    openTriggerConfirmationModal: () => void;
  }

  const {
    class: className,
    namespace,
    schedule,
    openBackfillConfirmationModal,
    openTriggerConfirmationModal,
  }: Props = $props();

  const recordedRuns = $derived(toRecentWorkflowRuns(schedule));

  // Bumped to read the statuses again while a run still reads Running.
  let recheck = $state(0);
  // The last statuses read, shown while the next read is in flight so a
  // re-check does not flash the recorded (often stale) statuses.
  let lastRuns: RecentWorkflowRunEnriched[] | null = $state(null);

  const pendingRuns = $derived(
    lastRuns && isSameRunList(lastRuns, recordedRuns) ? lastRuns : recordedRuns,
  );

  const enrichedRunsPromise = $derived.by(() => {
    void recheck;
    return fetchRecentWorkflowRunStatuses({
      namespace,
      scheduleId: schedule.schedule_id,
      runs: recordedRuns,
    });
  });

  $effect(() => {
    const promise = enrichedRunsPromise;
    const attempt = recheck;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    promise
      .then((runs) => {
        if (stopped) return;
        lastRuns = runs;
        if (hasRunningRun(runs)) {
          timer = setTimeout(
            () => (recheck = attempt + 1),
            nextRunningRecheckDelay(attempt),
          );
        }
      })
      .catch(() => {});
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  });
</script>

{#if !recordedRuns.length}
  <WorkflowRunsEmpty
    class={className}
    title={translate('schedules.workflow-runs-empty-state-recent-title')}
    description={translate(
      'schedules.workflow-runs-empty-state-recent-description',
    )}
    {openBackfillConfirmationModal}
    {openTriggerConfirmationModal}
  />
{:else}
  {#await enrichedRunsPromise}
    {@render runList(pendingRuns)}
  {:then runs}
    {@render runList(runs)}
  {:catch}
    {@render runList(recordedRuns)}
  {/await}
{/if}

{#snippet runList(runs: (RecentWorkflowRun | RecentWorkflowRunEnriched)[])}
  <ul class={twMerge('flex flex-col gap-2', className)}>
    {#each runs as run, i (run.runId || i)}
      {@const isEnriched =
        'delayed' in run && 'taskFailure' in run && 'inVisibility' in run}
      <li
        class="grid grid-cols-[max-content_1fr] gap-x-2 gap-y-1 border-b border-primary py-2 sm:grid-cols-[minmax(max-content,7rem)_1fr_max-content]"
      >
        <div class="col-start-1 row-start-1 flex items-center">
          <WorkflowStatusBadge
            status={run.status}
            delayed={isEnriched && run.delayed}
            taskFailure={isEnriched && run.taskFailure}
          />
        </div>

        <div
          class="col-span-2 row-start-2 flex justify-center sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:justify-start"
        >
          {#if isEnriched && run.inVisibility}
            <Link
              href={routeForWorkflow({
                workflow: run.workflowId,
                run: run.runId,
                namespace,
              })}
            >
              {run.workflowId}
            </Link>
          {:else}
            {run.workflowId}
          {/if}
        </div>

        <p
          class="col-start-2 row-start-1 flex items-center justify-end text-end font-mono sm:col-start-3"
        >
          {$timestamp(run.actualTime)}
        </p>
      </li>
    {/each}
  </ul>
{/snippet}
