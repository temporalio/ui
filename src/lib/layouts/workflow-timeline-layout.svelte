<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';

  import ActivityCommands from '$lib/components/activity/activity-commands.svelte';
  import {
    createControllerTimelineRun,
    type TimelineRun,
  } from '$lib/components/lines-and-dots/timeline-graph';
  import WorkflowError from '$lib/components/lines-and-dots/workflow-error.svelte';
  import WorkflowTimeline from '$lib/components/lines-and-dots/workflow-timeline.svelte';
  import DownloadEventHistoryModal from '$lib/components/workflow/download-event-history-modal.svelte';
  import InputAndResults from '$lib/components/workflow/input-and-results.svelte';
  import RunTimelineHeading from '$lib/components/workflow/run-timeline-heading.svelte';
  import ToggleButton from '$lib/holocene/toggle-button/toggle-button.svelte';
  import ToggleButtons from '$lib/holocene/toggle-button/toggle-buttons.svelte';
  import { translate } from '$lib/i18n/translate';
  import { IconDownload } from '$lib/io/icon';
  import { getWorkflowHistoryController } from '$lib/services/workflow-history-controller.svelte.js';
  import {
    collapseIdleTime,
    eventFilterSort,
    type EventSortOrder,
    showTimelineEventGroups,
  } from '$lib/stores/event-view';
  import { pauseLiveUpdates } from '$lib/stores/events';
  import { eventStatusFilter, eventTypeFilter } from '$lib/stores/filters';
  import { triggerRefresh, workflowRun } from '$lib/stores/workflow-run';
  import type {
    EventTypeFilterChange,
    WorkflowTaskFailedEvent,
    WorkflowTaskTimedOutEvent,
  } from '$lib/types/events';
  import type { WorkflowExecution } from '$lib/types/workflows';
  import {
    parseEventFilterParams,
    updateEventFilterParams,
  } from '$lib/utilities/event-filter-params';

  const historyController = getWorkflowHistoryController();

  const namespace = $derived(page.params.namespace);
  const workflow = $derived($workflowRun.workflow);

  // WorkflowRunLayout renders this page only once the workflow has loaded.
  const initialWorkflow = $workflowRun.workflow as WorkflowExecution;
  const timelineRuns: TimelineRun[] = [
    createControllerTimelineRun({
      identity: historyController.workflowExecutionIdentity,
      getController: () => historyController,
      getWorkflow: () => workflow ?? initialWorkflow,
    }),
  ];

  const urlParams = $derived(parseEventFilterParams(page.url));
  $effect(() => {
    $eventFilterSort = urlParams.sort;
    $pauseLiveUpdates = urlParams.refresh_off;
    $eventStatusFilter = urlParams.statusFilter;
  });

  const onAutoRefreshToggle = () => {
    updateEventFilterParams(
      page.url,
      { refresh_off: !$pauseLiveUpdates },
      goto,
    );
  };

  const onSortChange = (sort: EventSortOrder) => {
    updateEventFilterParams(page.url, { sort }, goto);
  };

  const onCollapseIdleTimeChange = (collapsed: boolean) => {
    $collapseIdleTime = collapsed ? 'on' : 'off';
  };

  const onEventTypeFilterChange = ({
    eventTypes,
    statusFilter,
    allEventTypes,
  }: EventTypeFilterChange) => {
    $eventTypeFilter = eventTypes;
    $eventStatusFilter = statusFilter;
    updateEventFilterParams(
      page.url,
      { categories: allEventTypes ? null : eventTypes, statusFilter },
      goto,
    );
  };

  const onEventGroupsVisibleChange = (eventGroupsVisible: boolean) => {
    void showTimelineEventGroups.save(eventGroupsVisible);
  };

  const workflowTaskFailedError = $derived.by(() => {
    if (!historyController.fetchComplete) return undefined;
    return historyController.history.workflowTaskFailedEvent as
      | WorkflowTaskFailedEvent
      | WorkflowTaskTimedOutEvent
      | undefined;
  });

  const isNotPending = $derived(
    Boolean(workflow && !workflow?.isRunning && !workflow?.isPaused),
  );

  let showDownloadPrompt = $state(false);
</script>

<InputAndResults events={historyController.history.events} />
<div class="flex flex-col gap-2">
  {#if workflowTaskFailedError}
    <WorkflowError
      error={workflowTaskFailedError}
      pendingTask={workflow?.pendingWorkflowTask}
    />
  {/if}
</div>

{#if workflow}
  <RunTimelineHeading {namespace} {workflow} />
  <WorkflowTimeline
    runs={timelineRuns}
    sort={$eventFilterSort}
    {onSortChange}
    collapseIdleTime={$collapseIdleTime === 'on'}
    {onCollapseIdleTimeChange}
    eventTypes={$eventTypeFilter}
    failedOrPendingOnly={$eventStatusFilter}
    {onEventTypeFilterChange}
    eventGroupKeys={urlParams.eventGroups}
    eventGroupsVisiblePreference={$showTimelineEventGroups}
    {onEventGroupsVisibleChange}
  >
    {#snippet controls()}
      <ToggleButtons>
        <ToggleButton
          disabled={isNotPending}
          data-testid="pause"
          size="sm"
          variant="tertiary"
          onclick={onAutoRefreshToggle}
        >
          <span
            class="h-1.5 w-1.5 rounded-full {$pauseLiveUpdates || isNotPending
              ? 'bg-content-tertiary'
              : 'bg-content-static-success'}"
          ></span>
          {$pauseLiveUpdates || isNotPending
            ? translate('workflows.auto-refresh-off')
            : translate('workflows.auto-refresh-on')}
        </ToggleButton>
        <ToggleButton
          data-testid="download"
          LeadingIcon={IconDownload}
          size="sm"
          variant="tertiary"
          onclick={() => (showDownloadPrompt = true)}
        >
          {translate('common.download')}
        </ToggleButton>
      </ToggleButtons>
    {/snippet}
    {#snippet activityActions(activity)}
      <ActivityCommands
        {activity}
        workflowExecutionIdentity={historyController.workflowExecutionIdentity}
        {workflow}
        onRefresh={triggerRefresh}
        class="justify-end"
      />
    {/snippet}
  </WorkflowTimeline>

  <DownloadEventHistoryModal
    bind:open={showDownloadPrompt}
    {namespace}
    workflowId={workflow.id}
    runIds={[workflow.runId]}
  />
{/if}
