<script lang="ts">
  import { untrack } from 'svelte';

  import { beforeNavigate, goto } from '$app/navigation';
  import { page } from '$app/state';

  import ActivityCommands from '$lib/components/activity/activity-commands.svelte';
  import EventGroupControls from '$lib/components/lines-and-dots/event-group-filter/event-group-controls.svelte';
  import type { RowId } from '$lib/components/lines-and-dots/timeline-graph/timeline-row';
  import { createControllerTimelineRun } from '$lib/components/lines-and-dots/timeline-graph/timeline-run';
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
  import {
    parseEventFilterParams,
    updateEventFilterParams,
  } from '$lib/utilities/event-filter-params';

  const historyController = getWorkflowHistoryController();

  const namespace = $derived(page.params.namespace);
  const workflow = $derived($workflowRun.workflow);

  const hasWorkflow = $derived(Boolean(workflow));
  const timelineRuns = $derived.by(() => {
    const initialWorkflow = untrack(() => workflow);
    if (!hasWorkflow || !initialWorkflow) {
      return [];
    }
    return [
      createControllerTimelineRun(
        historyController,
        () => workflow ?? initialWorkflow,
      ),
    ];
  });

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

  const hasTimelineEventGroups = $derived(
    historyController.history.hasTimelineEventGroups,
  );
  const eventGroupsVisible = $derived(
    $showTimelineEventGroups ??
      historyController.history.hasUserDefinedEventGroups,
  );

  const onEventGroupsToggle = () => {
    activeRowId = undefined;
    void showTimelineEventGroups.save(!eventGroupsVisible);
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

  let activeRowId = $state<RowId>();

  beforeNavigate(() => {
    activeRowId = undefined;
  });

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
    {eventGroupsVisible}
    bind:activeRowId
  >
    {#snippet controls()}
      <ToggleButtons
        class={hasTimelineEventGroups
          ? 'empty:hidden [&>:last-child_.menu-button-anchor>button]:rounded-r'
          : 'empty:hidden [&_.menu-button-anchor>button]:rounded [&_.menu-button-anchor>button]:border-l'}
      >
        <EventGroupControls
          options={historyController.history.eventGroupOptions}
        >
          {#snippet toggle()}
            {#if hasTimelineEventGroups}
              <ToggleButton
                data-testid="toggle-event-groups"
                size="sm"
                variant="tertiary"
                class="rounded-l [&:not(:last-child)]:border-r"
                onclick={onEventGroupsToggle}
              >
                {eventGroupsVisible
                  ? translate('workflows.hide-event-groups')
                  : translate('workflows.show-event-groups')}
              </ToggleButton>
            {/if}
          {/snippet}
        </EventGroupControls>
      </ToggleButtons>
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
    runId={workflow.runId}
  />
{/if}
