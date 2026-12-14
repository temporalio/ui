<script lang="ts">
  import { untrack } from 'svelte';

  import { goto } from '$app/navigation';
  import { page } from '$app/state';

  import EventGroupControls from '$lib/components/lines-and-dots/event-group-filter/event-group-controls.svelte';
  import type { RowId } from '$lib/components/lines-and-dots/timeline-graph/timeline-row';
  import {
    createControllerTimelineRun,
    type TimelineRun,
  } from '$lib/components/lines-and-dots/timeline-graph/timeline-run';
  import WorkflowTimeline from '$lib/components/lines-and-dots/workflow-timeline.svelte';
  import DownloadEventHistoryModal from '$lib/components/workflow/download-event-history-modal.svelte';
  import Skeleton from '$lib/holocene/skeleton/index.svelte';
  import ToggleButton from '$lib/holocene/toggle-button/toggle-button.svelte';
  import ToggleButtons from '$lib/holocene/toggle-button/toggle-buttons.svelte';
  import { translate } from '$lib/i18n/translate';
  import { IconDownload } from '$lib/io/icon';
  import { allEventTypeOptions } from '$lib/models/event-history/get-event-categorization';
  import type { WorkflowHistoryController } from '$lib/services/workflow-history-controller.svelte';
  import {
    collapseIdleTime,
    type EventSortOrder,
    showTimelineEventGroups,
  } from '$lib/stores/event-view';
  import type { EventTypeFilterChange } from '$lib/types/events';
  import type { WorkflowExecution } from '$lib/types/workflows';
  import {
    parseEventFilterParams,
    updateEventFilterParams,
  } from '$lib/utilities/event-filter-params';
  import { routeForWorkflowExecutionChain } from '$lib/utilities/route-for';
  import { toURL } from '$lib/utilities/to-url';
  import ChainHeader from '$lib/workflow-execution-chain/chain-header.svelte';
  import ChainMismatchWarning from '$lib/workflow-execution-chain/chain-mismatch-warning.svelte';
  import ChainSkeleton from '$lib/workflow-execution-chain/chain-skeleton.svelte';
  import {
    extendRange,
    handOff,
    isSameRange,
    jumpToLive,
    runIdsInRange,
    type RunRange,
    selectRun,
  } from '$lib/workflow-execution-chain/run-range';
  import { RunStrip } from '$lib/workflow-execution-chain/run-strip';
  import {
    TRANSITION_ICONS,
    TRANSITION_LABELS,
    transitionOf,
  } from '$lib/workflow-execution-chain/run-strip/transitions';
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
      unsubscribeFromHandOffs();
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

  let range = $state<RunRange>();
  let selectionGeneration = $state(0);

  const currentRange = $derived(
    range ?? (chain.latestRunId ? jumpToLive(chain.latestRunId) : undefined),
  );
  const windowRunIds = () => chain.runs.map((run) => run.runId);
  const rangeRunIds = $derived(
    currentRange ? runIdsInRange(currentRange, windowRunIds()) : [],
  );
  const selectedRunId = $derived(currentRange?.newestRunId ?? null);

  const setRange = (nextRange: RunRange) => {
    range = nextRange;
    chain.prioritizeRange(runIdsInRange(nextRange, windowRunIds()));
  };

  const selectRange = (nextRange: RunRange) => {
    if (currentRange && isSameRange(currentRange, nextRange)) {
      return;
    }
    setRange(nextRange);
    selectionGeneration += 1;
    activeRowId = undefined;
  };

  const onSelect = (runId: string, { extend }: { extend: boolean }) => {
    if (!extend) {
      selectRange(selectRun(runId));
      return;
    }
    if (!currentRange) {
      return;
    }
    const nextRange = extendRange(currentRange, windowRunIds(), runId);
    if (!isSameRange(currentRange, nextRange)) {
      setRange(nextRange);
    }
  };

  const onJumpToLive = () => {
    if (!chain.latestRunId) {
      return;
    }
    selectRange(jumpToLive(chain.latestRunId));
  };

  // Subscribed during init, before the strip's effect subscribes, so the strip
  // reads the extended range when it announces the hand-off.
  const unsubscribeFromHandOffs = chain.subscribe((event) => {
    if (event.type !== 'handOff') {
      return;
    }
    const nextRange = handOff(range, windowRunIds(), event.runId);
    if (nextRange && nextRange !== range) {
      setRange(nextRange);
    }
  });

  const timelineRunsByController = new WeakMap<
    WorkflowHistoryController,
    TimelineRun
  >();

  const createTimelineRun = (
    controller: WorkflowHistoryController,
    initialWorkflow: WorkflowExecution,
  ): TimelineRun => {
    const { runId } = controller.workflowExecutionIdentity;
    return createControllerTimelineRun(
      controller,
      () => chain.runOf(runId)?.workflow ?? initialWorkflow,
      {
        getLoadError: () => {
          const cardLoad = chain.cardLoads.get(runId);
          return cardLoad?.status === 'error' ? cardLoad.error : undefined;
        },
        getBoundaryMarker: () => {
          const chainRun = chain.runOf(runId);
          const transition = chainRun ? transitionOf(chainRun) : null;
          if (!transition) {
            return null;
          }
          return {
            kind: transition,
            icon: TRANSITION_ICONS[transition],
            label: translate(TRANSITION_LABELS[transition]),
          };
        },
      },
    );
  };

  const timelineRunOf = (runId: string): TimelineRun | undefined => {
    const controller = chain.controllers.get(runId);
    const workflow = chain.runOf(runId)?.workflow;
    if (!controller || !workflow) {
      return undefined;
    }
    const cached = timelineRunsByController.get(controller);
    if (cached) {
      return cached;
    }
    const timelineRun = untrack(() => createTimelineRun(controller, workflow));
    timelineRunsByController.set(controller, timelineRun);
    return timelineRun;
  };

  const timelineRuns = $derived(
    rangeRunIds.flatMap((runId) => timelineRunOf(runId) ?? []),
  );

  let activeRowId = $state<RowId>();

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
    {:else if currentRange}
      <RunStrip {chain} range={currentRange} {onSelect} {onJumpToLive} />
    {/if}
    {#if selectedRunId && timelineRuns.length > 0}
      {#key selectionGeneration}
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
        runId={selectedRunId}
        runIds={rangeRunIds}
      />
    {:else if chain.runs.length > 0}
      <Skeleton class="h-96 rounded-lg" />
    {/if}
  </div>
{/if}
