<script lang="ts">
  import { untrack } from 'svelte';

  import { goto } from '$app/navigation';
  import { page } from '$app/state';

  import EventGroupControls from '$lib/components/lines-and-dots/event-group-filter/event-group-controls.svelte';
  import type { RowId } from '$lib/components/lines-and-dots/timeline-graph';
  import WorkflowTimeline from '$lib/components/lines-and-dots/workflow-timeline.svelte';
  import DownloadEventHistoryModal from '$lib/components/workflow/download-event-history-modal.svelte';
  import Skeleton from '$lib/holocene/skeleton/index.svelte';
  import ToggleButton from '$lib/holocene/toggle-button/toggle-button.svelte';
  import ToggleButtons from '$lib/holocene/toggle-button/toggle-buttons.svelte';
  import { translate } from '$lib/i18n/translate';
  import { IconDownload } from '$lib/io/icon';
  import { allEventTypeOptions } from '$lib/models/event-history/get-event-categorization';
  import {
    collapseIdleTime,
    type EventSortOrder,
    showTimelineEventGroups,
  } from '$lib/stores/event-view';
  import type { EventTypeFilterChange } from '$lib/types/events';
  import {
    parseEventFilterParams,
    updateEventFilterParams,
  } from '$lib/utilities/event-filter-params';
  import { routeForWorkflowExecutionChain } from '$lib/utilities/route-for';
  import { toURL } from '$lib/utilities/to-url';
  import ChainHeader from '$lib/workflow-execution-chain/chain-header.svelte';
  import ChainMismatchWarning from '$lib/workflow-execution-chain/chain-mismatch-warning.svelte';
  import ChainSkeleton from '$lib/workflow-execution-chain/chain-skeleton.svelte';
  import { RunRangeSelection } from '$lib/workflow-execution-chain/run-range-selection.svelte';
  import { RunStrip } from '$lib/workflow-execution-chain/run-strip';
  import WorkflowChainError from '$lib/workflow-execution-chain/workflow-chain-error.svelte';
  import { WorkflowExecutionChain } from '$lib/workflow-execution-chain/workflow-execution-chain.svelte';

  export interface WorkflowExecutionChainProps {
    namespace: string;
    workflowId: string;
    firstRunId: string;
  }

  let { namespace, workflowId, firstRunId }: WorkflowExecutionChainProps =
    $props();

  const chain = new WorkflowExecutionChain(
    // the whole component remount if the identity changes so we do not need to
    // do anything handling of identity change
    untrack(() => ({ namespace, workflowId, firstRunId })),
  );

  const selection = new RunRangeSelection(chain);

  $effect(function loadChain() {
    let mounted = true;

    void chain.load().then(({ redirectFirstRunId }) => {
      if (!mounted || !redirectFirstRunId) {
        return;
      }

      void goto(
        toURL(
          routeForWorkflowExecutionChain({
            namespace,
            workflow: workflowId,
            firstRunId: redirectFirstRunId,
          }),
          page.url.searchParams,
        ),
        { replaceState: true },
      );
    });

    return function disposeChain() {
      mounted = false;
      selection.dispose();
      chain.dispose();
    };
  });

  const filterParams = $derived(parseEventFilterParams(page.url));
  const defaultEventTypes = allEventTypeOptions.map(({ value }) => value);
  const eventTypes = $derived(filterParams.categories ?? defaultEventTypes);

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
    updateEventFilterParams(
      page.url,
      { categories: allEventTypes ? null : eventTypes, statusFilter },
      goto,
    );
  };

  const timelineRuns = $derived(
    selection.runIds.flatMap((runId) => chain.timelineRunOf(runId) ?? []),
  );

  // Cleared on each new selection, when the timeline remounts.
  let activeRowId = $derived.by((): RowId | undefined => {
    void selection.generation;
    return undefined;
  });

  const eventGroupsVisible = $derived(
    $showTimelineEventGroups ??
      timelineRuns.some((run) => run.hasUserDefinedEventGroups),
  );

  const onEventGroupsToggle = () => {
    activeRowId = undefined;
    void showTimelineEventGroups.save(!eventGroupsVisible);
  };

  let showDownloadPrompt = $state(false);
</script>

{#if chain.resolution.kind === 'failed'}
  <WorkflowChainError {namespace} {workflowId} error={chain.resolution.error} />
{:else if chain.resolution.kind === 'mismatch'}
  <ChainMismatchWarning
    {namespace}
    {workflowId}
    {firstRunId}
    mismatch={chain.resolution.mismatch}
  />
{:else}
  <div class="flex flex-col gap-6">
    <ChainHeader {chain} />
    {#if chain.runs.length === 0}
      <ChainSkeleton />
    {:else if selection.range}
      <RunStrip {chain} {selection} range={selection.range} />
    {/if}
    {#if selection.newestRunId && timelineRuns.length > 0}
      {#key selection.generation}
        <WorkflowTimeline
          runs={timelineRuns}
          sort={filterParams.sort}
          {onSortChange}
          collapseIdleTime={$collapseIdleTime === 'on'}
          {onCollapseIdleTimeChange}
          {eventTypes}
          failedOrPendingOnly={filterParams.statusFilter}
          {onEventTypeFilterChange}
          eventGroupKeys={filterParams.eventGroups}
          {eventGroupsVisible}
          bind:activeRowId
        >
          {#snippet controls(source)}
            <ToggleButtons
              class={source.hasTimelineEventGroups
                ? 'empty:hidden [&>:last-child_.menu-button-anchor>button]:rounded-r'
                : 'empty:hidden [&_.menu-button-anchor>button]:rounded [&_.menu-button-anchor>button]:border-l'}
            >
              <EventGroupControls options={source.eventGroupOptions}>
                {#snippet toggle()}
                  {#if source.hasTimelineEventGroups}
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
        </WorkflowTimeline>
      {/key}
      <DownloadEventHistoryModal
        bind:open={showDownloadPrompt}
        {namespace}
        {workflowId}
        runIds={selection.runIds}
      />
    {:else if chain.runs.length > 0}
      <Skeleton class="h-96 rounded-lg" />
    {/if}
  </div>
{/if}
