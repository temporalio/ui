import type { EventGroupKey } from '$lib/models/event-history/event-group-markers';
import {
  createTimelineEventGroupFilter,
  type TimelineEventGroup,
} from '$lib/models/event-history/timeline-event-groups';
import type {
  EventGroupMatcher,
  LazyGroup,
} from '$lib/services/grouped-event-buffer';
import type { EventTypeCategory } from '$lib/types/events';
import {
  getFailedOrPendingGroups,
  isFailedOrPendingGroup,
} from '$lib/utilities/get-failed-or-pending';
import { memoizeLast } from '$lib/utilities/memoize-last';

import { buildGroupSpans, type GroupSpan } from './build-time-segments';
import {
  getTimelineGroups,
  joinTimelineGroupPartition,
  partitionTimelineGroups,
} from './timeline-partition';
import { createRowFactory, type TimelineRow } from './timeline-row';
import { descMinIdOf, isRunLoaded, type TimelineRun } from './timeline-run';

/**
 * `eventGroupKeys` is compared by identity, so pass an array that keeps its
 * identity while the keys are unchanged.
 */
export type RowFilters = {
  eventTypes: EventTypeCategory[] | undefined;
  failedOrPendingOnly: boolean;
  eventGroupKeys: readonly EventGroupKey[];
};

export type SelectedEventGroup = { runId: string; key: EventGroupKey };

/**
 * One Run's rows, split so several Runs' sides can be concatenated before they
 * are joined.
 */
export type RunRows = {
  pending: TimelineRow[];
  rest: TimelineRow[];
  unfilteredCount: number;
  selectedEventGroup: TimelineEventGroup<LazyGroup> | undefined;
};

export function filterGroupsByCategory(
  groups: LazyGroup[],
  eventTypes: EventTypeCategory[] | undefined,
  eventGroupMatcher: EventGroupMatcher | undefined,
): LazyGroup[] {
  if (!eventTypes && !eventGroupMatcher) {
    return groups;
  }
  return groups.filter(
    (group) =>
      (!eventTypes || eventTypes.includes(group.category)) &&
      (!eventGroupMatcher || eventGroupMatcher.hasGroup(group.id)),
  );
}

export function combineRunRows(
  runRows: RunRows[],
  reverseSort: boolean,
): TimelineRow[] {
  const pending: TimelineRow[] = [];
  const rest: TimelineRow[] = [];
  for (const rows of runRows) {
    pending.push(...rows.pending);
    rest.push(...rows.rest);
  }
  return joinTimelineGroupPartition({ pending, rest }, reverseSort);
}

export type RunRowBuilder = ReturnType<typeof createRunRowBuilder>;

/**
 * Builds one Run's rows. Each step remembers its last inputs, so a Run whose
 * events and filters haven't changed returns the same arrays and rows.
 */
export function createRunRowBuilder(run: TimelineRun) {
  const rows = createRowFactory(run.runId);
  const filterEventGroupsByType = createTimelineEventGroupFilter<LazyGroup>();

  const categoryFilteredGroups = memoizeLast(
    (
      lazyGroups: LazyGroup[],
      eventTypes: EventTypeCategory[] | undefined,
      eventGroupKeys: readonly EventGroupKey[],
    ) =>
      filterGroupsByCategory(
        lazyGroups,
        eventTypes,
        run.eventGroupMatcher(eventGroupKeys),
      ),
  );

  const statusFilteredGroups = memoizeLast(getFailedOrPendingGroups<LazyGroup>);

  const partitionGroupRows = memoizeLast(
    (groups: LazyGroup[], loaded: boolean, descMinId: number) => {
      const partition = partitionTimelineGroups(groups, loaded, descMinId);
      return {
        pending: partition.pending.map(rows.groupRow),
        rest: partition.rest.map(rows.groupRow),
      };
    },
  );

  const groupSpansOf = memoizeLast(buildGroupSpans);

  const categoryFiltered = ({ eventTypes, eventGroupKeys }: RowFilters) =>
    categoryFilteredGroups(run.lazyGroups, eventTypes, eventGroupKeys);

  /**
   * The times the scale is built from: every category-filtered group, whatever
   * the failed-or-pending filter hides.
   */
  function groupSpans(filters: RowFilters): GroupSpan[] {
    return groupSpansOf(categoryFiltered(filters));
  }

  function groupRows(filters: RowFilters): RunRows {
    const categoryGroups = categoryFiltered(filters);
    const visibleGroups = statusFilteredGroups(
      categoryGroups,
      filters.failedOrPendingOnly,
    );
    const { pending, rest } = partitionGroupRows(
      visibleGroups,
      isRunLoaded(run),
      descMinIdOf(run.status),
    );
    return {
      pending,
      rest,
      unfilteredCount: categoryGroups.length,
      selectedEventGroup: undefined,
    };
  }

  function eventGroupRows(
    filters: RowFilters,
    selection: SelectedEventGroup | undefined,
    reverseSort: boolean,
  ): RunRows {
    const { eventTypes, failedOrPendingOnly, eventGroupKeys } = filters;
    const loaded = isRunLoaded(run);
    const descMinId = descMinIdOf(run.status);

    const hasSelectedKeys =
      eventGroupKeys.length > 0 &&
      run.eventGroupOptions.some(({ group }) =>
        eventGroupKeys.includes(group.key),
      );
    const eventGroups = filterEventGroupsByType(
      hasSelectedKeys
        ? run.timelineEventGroups.filter((group) =>
            eventGroupKeys.includes(group.key),
          )
        : run.timelineEventGroups,
      (lifecycleGroup) =>
        (!eventTypes || eventTypes.includes(lifecycleGroup.category)) &&
        (!failedOrPendingOnly || isFailedOrPendingGroup(lifecycleGroup)),
    );

    const selectedEventGroup =
      selection?.runId === run.runId
        ? eventGroups.find((group) => group.key === selection.key)
        : undefined;

    let { pending, rest } = partitionTimelineGroups<TimelineRow>(
      eventGroups.map(rows.eventGroupRow),
      loaded,
      descMinId,
    );

    if (selectedEventGroup) {
      const lifecycleRows = getTimelineGroups(
        selectedEventGroup.lifecycleGroups,
        reverseSort,
        loaded,
        descMinId,
      ).map(rows.groupRow);
      const expand = (side: TimelineRow[]) =>
        side.flatMap((row): TimelineRow[] => {
          if (row.kind !== 'eventGroup' || row.group !== selectedEventGroup) {
            return [row];
          }
          return reverseSort
            ? [...lifecycleRows, row]
            : [row, ...lifecycleRows];
        });
      pending = expand(pending);
      rest = expand(rest);
    }

    const unfilteredCount = pending.length + rest.length;
    if (failedOrPendingOnly) {
      const isVisible = (row: TimelineRow) =>
        row.kind === 'eventGroup' || isFailedOrPendingGroup(row);
      pending = pending.filter(isVisible);
      rest = rest.filter(isVisible);
    }

    return {
      pending,
      rest,
      unfilteredCount,
      selectedEventGroup,
    };
  }

  return { groupRows, eventGroupRows, groupSpans };
}
