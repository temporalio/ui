<script lang="ts">
  import { onMount, type Snippet } from 'svelte';

  import EventTypeFilter from '$lib/components/lines-and-dots/event-type-filter.svelte';
  import TimelineGraph from '$lib/components/lines-and-dots/timeline-graph/timeline-graph.svelte';
  import type {
    EventGroupRow,
    RowId,
  } from '$lib/components/lines-and-dots/timeline-graph/timeline-row';
  import type { SelectedEventGroup } from '$lib/components/lines-and-dots/timeline-graph/timeline-rows';
  import type { TimelineRun } from '$lib/components/lines-and-dots/timeline-graph/timeline-run';
  import { TimelineSource } from '$lib/components/lines-and-dots/timeline-graph/timeline-source.svelte';
  import type { Timeline } from '$lib/components/lines-and-dots/timeline-graph/timeline.svelte';
  import ToggleButton from '$lib/holocene/toggle-button/toggle-button.svelte';
  import ToggleButtons from '$lib/holocene/toggle-button/toggle-buttons.svelte';
  import { translate } from '$lib/i18n/translate';
  import {
    IconArrowAscending,
    IconArrowDescending,
    IconCollapse,
  } from '$lib/io/icon';
  import type { EventGroupKey } from '$lib/models/event-history/event-group-markers';
  import type { EventSortOrder } from '$lib/stores/event-view';
  import type {
    EventTypeCategory,
    EventTypeFilterChange,
    PendingActivity,
  } from '$lib/types/events';

  interface Props {
    runs: TimelineRun[];
    sort: EventSortOrder;
    onSortChange: (sort: EventSortOrder) => void;
    collapseIdleTime: boolean;
    onCollapseIdleTimeChange: (collapseIdleTime: boolean) => void;
    eventTypes: EventTypeCategory[];
    failedOrPendingOnly: boolean;
    onEventTypeFilterChange: (change: EventTypeFilterChange) => void;
    eventGroupKeys?: EventGroupKey[];
    eventGroupsVisible?: boolean;
    activeRowId?: RowId;
    controls?: Snippet;
    activityActions?: Snippet<[PendingActivity]>;
  }

  let {
    runs,
    sort,
    onSortChange,
    collapseIdleTime,
    onCollapseIdleTimeChange,
    eventTypes,
    failedOrPendingOnly,
    onEventTypeFilterChange,
    eventGroupKeys = [],
    eventGroupsVisible = false,
    activeRowId = $bindable(),
    controls,
    activityActions,
  }: Props = $props();

  const reverseSort = $derived(sort === 'descending');

  const eventGroupKeysParam = $derived(JSON.stringify(eventGroupKeys));
  const stableEventGroupKeys = $derived<EventGroupKey[]>(
    JSON.parse(eventGroupKeysParam),
  );

  let eventGroupSelection = $state<SelectedEventGroup>();

  const source = new TimelineSource({
    getRuns: () => runs,
    getFilters: () => ({
      eventTypes,
      failedOrPendingOnly,
      eventGroupKeys: stableEventGroupKeys,
    }),
    getReverseSort: () => reverseSort,
    getEventGroupsVisible: () => eventGroupsVisible,
    getSelectedEventGroup: () => eventGroupSelection,
  });

  const selectedEventGroup = $derived(source.selectedEventGroup);

  $effect(() => {
    if (eventGroupSelection && !selectedEventGroup) {
      eventGroupSelection = undefined;
      activeRowId = undefined;
    }
  });

  const onSelectEventGroup = ({ runId, group }: EventGroupRow) => {
    const isSelected =
      eventGroupSelection?.runId === runId &&
      eventGroupSelection.key === group.key;
    eventGroupSelection = isSelected ? undefined : { runId, key: group.key };
  };

  const onCloseEventGroup = () => {
    eventGroupSelection = undefined;
  };

  const onSort = () => {
    onSortChange(reverseSort ? 'ascending' : 'descending');
  };

  onMount(() => source.resume());

  let timeline = $state<Timeline>();

  const handleTimelineInit = (initializedTimeline: Timeline) => {
    timeline = initializedTimeline;
  };

  const onToggleIdleTime = () => {
    if (!timeline) {
      return;
    }
    if (timeline.allCollapsibleSegmentsCollapsed) {
      timeline.expandAllSegments();
      onCollapseIdleTimeChange(false);
      return;
    }
    timeline.collapseAllSegments();
    onCollapseIdleTimeChange(true);
  };
</script>

<!--
  Wrapper: single flex child so the parent's gap-4 only applies once (above
  this block). The controls bar sticks below the top-nav while the page scrolls
  the timeline past it; the timeline virtualizes itself via IntersectionObserver.
-->
<div>
  <div
    class="sticky top-0 z-[11] flex flex-wrap items-center justify-between gap-2 bg-background-primary pb-2 text-primary md:top-[var(--top-nav-height)] md:pt-2 xl:gap-8"
  >
    <div class="flex items-center gap-2">
      <ToggleButtons class="[&_.menu-button-anchor>button]:rounded">
        <EventTypeFilter
          compact={false}
          {eventTypes}
          statusFilter={failedOrPendingOnly}
          menuPosition="left"
          onChange={onEventTypeFilterChange}
        />
      </ToggleButtons>
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <ToggleButtons>
        <ToggleButton
          LeadingIcon={reverseSort ? IconArrowDescending : IconArrowAscending}
          data-testid="zoom-in"
          onclick={onSort}
          size="sm"
          variant="tertiary"
        >
          {reverseSort ? 'Descending' : 'Ascending'}
        </ToggleButton>
        <ToggleButton
          LeadingIcon={IconCollapse}
          data-testid="toggle-idle-time"
          loading={source.loading}
          disabled={!source.loaded || !timeline?.hasCollapsibleSegments}
          onclick={onToggleIdleTime}
          size="sm"
          variant="tertiary"
        >
          {timeline?.allCollapsibleSegmentsCollapsed
            ? translate('workflows.show-idle-time')
            : translate('workflows.hide-idle-time')}
        </ToggleButton>
      </ToggleButtons>
      {@render controls?.()}
    </div>
  </div>

  <TimelineGraph
    {source}
    rows={source.rows}
    scaleGroups={source.scaleRows}
    {selectedEventGroup}
    {onSelectEventGroup}
    {onCloseEventGroup}
    {reverseSort}
    bind:activeRowId
    {collapseIdleTime}
    totalExpectedEvents={source.estimatedTotalGroups}
    showLoadingRows={!source.showEventGroups}
    error={source.hasWorkflowTaskFailedError}
    onTimelineInit={handleTimelineInit}
    {activityActions}
  />
</div>
