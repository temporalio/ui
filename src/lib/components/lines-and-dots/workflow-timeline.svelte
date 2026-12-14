<script lang="ts">
  import { onMount, type Snippet } from 'svelte';

  import { beforeNavigate } from '$app/navigation';

  import EventTypeFilter from '$lib/components/lines-and-dots/event-type-filter.svelte';
  import {
    type RowId,
    type SelectedEventGroup,
    type Timeline,
    TimelineGraph,
    type TimelineRun,
    TimelineSource,
  } from '$lib/components/lines-and-dots/timeline-graph';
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
    controls?: Snippet<[TimelineSource]>;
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
    controls,
    activityActions,
  }: Props = $props();

  const reverseSort = $derived(sort === 'descending');

  const eventGroupKeysParam = $derived(JSON.stringify(eventGroupKeys));
  const stableEventGroupKeys = $derived<EventGroupKey[]>(
    JSON.parse(eventGroupKeysParam),
  );

  let activeRowId = $state<RowId>();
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
    getEventGroupSelection: () => eventGroupSelection,
  });

  beforeNavigate(() => {
    activeRowId = undefined;
  });

  // Toggling swaps the row set, so a stale open row would reopen when its row
  // returns.
  $effect.pre(() => {
    void eventGroupsVisible;
    activeRowId = undefined;
  });

  // A selected event group that leaves the rows stays closed if it comes back.
  $effect.pre(() => {
    if (eventGroupSelection && !source.selectedEventGroup) {
      eventGroupSelection = undefined;
    }
  });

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
      {@render controls?.(source)}
    </div>
  </div>

  <TimelineGraph
    {source}
    bind:activeRowId
    bind:eventGroupSelection
    {collapseIdleTime}
    onTimelineInit={handleTimelineInit}
    {activityActions}
  />
</div>
