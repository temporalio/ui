import type { EventGroupKey } from '$lib/models/event-history/event-group-markers';
import {
  createTimelineEventGroupFilter,
  type TimelineEventGroup,
} from '$lib/models/event-history/timeline-event-groups';
import type {
  EventGroupMatcher,
  EventGroupOption,
  LazyGroup,
} from '$lib/services/grouped-event-buffer';
import type { EventTypeCategory } from '$lib/types/events';
import {
  getFailedOrPendingGroups,
  isFailedOrPendingGroup,
} from '$lib/utilities/get-failed-or-pending';

import { buildGroupSpans, type GroupSpan } from './group-spans';
import { memoizeLast } from './memoize-last';
import { createRowFactory, type TimelineRow } from './timeline-row';
import {
  descMinIdOf,
  isRunLoaded,
  type TimelineRun,
  type TimelineRunStatus,
} from './timeline-run';

/**
 * `eventGroupKeys` is compared by identity, so pass an array that keeps its
 * identity while the keys are unchanged. A Run's builder applies the keys
 * strictly: a Run with none of them has no rows. Pass them through
 * `getEventGroupKeysInRange` first, so keys no Run has are ignored.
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

/** Satisfied by both EventGroup and LazyGroup, so neither needs building. */
type PartitionableGroup = {
  isPending: boolean;
  initialEvent: { id: string };
};

type TimelineGroupPartition<T> = { pending: T[]; rest: T[] };

/**
 * Splits groups into the pending ones the timeline lifts to the top and the
 * rest, each side keeping event-ID order.
 *
 * Once loaded, every open group is pending. While loading, only an open group
 * at or after `descMinId` (the part the descending cursor has covered) is
 * pending: one before it may just be missing its later events, and lifting it
 * would make it jump once they arrive. With no descending page yet
 * (`descMinId` 0) nothing is pending.
 */
export const partitionTimelineGroups = <T extends PartitionableGroup>(
  groups: T[],
  loaded: boolean,
  descMinId: number,
): TimelineGroupPartition<T> => {
  if (!loaded && !descMinId) {
    return { pending: [], rest: groups };
  }

  const pending: T[] = [];
  const rest: T[] = [];
  for (const group of groups) {
    const isActivePending =
      group.isPending && (loaded || Number(group.initialEvent.id) >= descMinId);
    (isActivePending ? pending : rest).push(group);
  }
  return { pending, rest };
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

const NO_EVENT_GROUP_KEYS: readonly EventGroupKey[] = [];

/**
 * The keys to filter by: all of `keys` when any Run has at least one of them,
 * otherwise none, so a link with keys the range doesn't have shows every row.
 * Returns `keys` itself or one shared empty array, keeping identity stable.
 */
export function getEventGroupKeysInRange(
  keys: readonly EventGroupKey[],
  runs: TimelineRun[],
): readonly EventGroupKey[] {
  if (keys.length === 0) {
    return NO_EVENT_GROUP_KEYS;
  }
  const hasAnyKey = runs.some((run) =>
    run.eventGroupOptions.some(({ group }) => keys.includes(group.key)),
  );
  return hasAnyKey ? keys : NO_EVENT_GROUP_KEYS;
}

/**
 * One option per event group key across Runs given oldest first, in order of
 * first appearance. The label comes from the newest Run with the key, and the
 * event count is every Run's, since a key selects each Run's own group.
 */
export function combineEventGroupOptions(
  ...runOptions: EventGroupOption[][]
): EventGroupOption[] {
  if (runOptions.length === 1) {
    return runOptions[0];
  }
  const combined = new Map<EventGroupKey, EventGroupOption>();
  for (const options of runOptions) {
    for (const option of options) {
      const existing = combined.get(option.group.key);
      combined.set(
        option.group.key,
        existing
          ? {
              ...existing,
              group: option.group,
              eventCount: existing.eventCount + option.eventCount,
            }
          : option,
      );
    }
  }
  return [...combined.values()];
}

/**
 * Every Run's rows in on-screen order, top row first: all pending rows, then
 * the rest. Descending walks the Runs newest first and each Run's rows
 * backwards, so the newest row comes first.
 */
export function combineRunRows(
  runRows: RunRows[],
  reverseSort: boolean,
): TimelineRow[] {
  const combined: TimelineRow[] = [];
  const append = (side: 'pending' | 'rest') => {
    if (!reverseSort) {
      for (const rows of runRows) {
        combined.push(...rows[side]);
      }
      return;
    }
    for (let runIndex = runRows.length - 1; runIndex >= 0; runIndex--) {
      const sideRows = runRows[runIndex][side];
      for (let index = sideRows.length - 1; index >= 0; index--) {
        combined.push(sideRows[index]);
      }
    }
  };
  append('pending');
  append('rest');
  return combined;
}

export type LoadingGapKind = 'loading' | 'error';

/**
 * Where a Run that isn't loaded shows it: skeleton rows for the part still
 * loading, or one error row once its load has failed for good.
 */
export type LoadingGap = {
  runId: string;
  kind: LoadingGapKind;
  index: number;
  rowCount: number;
};

const GROUPS_PER_EVENT = 0.5;
const ROW_COUNT_WITHOUT_ESTIMATE = 50;

function estimateUnloadedRowCount(
  { pending, rest, unfilteredCount }: RunRows,
  totalExpectedEvents: number,
): number {
  const visibleCount = pending.length + rest.length;
  const estimatedTotal = totalExpectedEvents
    ? Math.max(
        unfilteredCount,
        Math.ceil(totalExpectedEvents * GROUPS_PER_EVENT),
      )
    : unfilteredCount;
  if (!estimatedTotal) {
    return visibleCount === 0 ? ROW_COUNT_WITHOUT_ESTIMATE : 0;
  }
  return Math.max(0, estimatedTotal - visibleCount);
}

/**
 * How many of a Run's rest rows, in event order, came from the ascending
 * cursor: all of them until the descending cursor's first page arrives. Uses
 * `initialEvent.id`, a real sequential event ID: a timer's or signal's group
 * ID can point at an earlier event.
 */
function countAscendingCursorRows(
  rest: TimelineRow[],
  descMinId: number,
): number {
  if (!descMinId) {
    return rest.length;
  }
  const index = rest.findIndex(
    (row) => Number(row.group.initialEvent.id) >= descMinId,
  );
  return index === -1 ? rest.length : index;
}

function getGapSize(
  status: TimelineRunStatus,
  rows: RunRows,
): { kind: LoadingGapKind; rowCount: number } | undefined {
  if (status.kind === 'loading') {
    const rowCount = estimateUnloadedRowCount(rows, status.totalExpectedEvents);
    return rowCount > 0 ? { kind: 'loading', rowCount } : undefined;
  }
  if (status.kind === 'partial' && status.error) {
    return { kind: 'error', rowCount: 1 };
  }
  return undefined;
}

/**
 * One gap per Run still loading or failed, in row order, at row indexes of
 * `combineRunRows`' output. A Run's gap sits between its rows from the
 * ascending cursor and its rows from the descending cursor. With no
 * descending page yet every loaded row is from the ascending cursor, so the
 * gap goes below them ascending and above them descending.
 */
export function getLoadingGaps(
  runs: TimelineRun[],
  runRows: RunRows[],
  reverseSort: boolean,
): LoadingGap[] {
  const gaps: LoadingGap[] = [];
  const runIndexes = [...runs.keys()];
  if (reverseSort) {
    runIndexes.reverse();
  }
  let blockStart = runRows.reduce(
    (total, rows) => total + rows.pending.length,
    0,
  );
  for (const runIndex of runIndexes) {
    const run = runs[runIndex];
    const { rest } = runRows[runIndex];
    const size = getGapSize(run.status, runRows[runIndex]);
    if (size) {
      const ascendingCount = countAscendingCursorRows(
        rest,
        descMinIdOf(run.status),
      );
      gaps.push({
        runId: run.runId,
        index:
          blockStart +
          (reverseSort ? rest.length - ascendingCount : ascendingCount),
        ...size,
      });
    }
    blockStart += rest.length;
  }
  return gaps;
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
    ) => {
      const eventGroupMatcher =
        eventGroupKeys.length > 0
          ? run.eventGroupMatcher(eventGroupKeys)
          : undefined;
      if (eventGroupKeys.length > 0 && !eventGroupMatcher) {
        return [];
      }
      return filterGroupsByCategory(lazyGroups, eventTypes, eventGroupMatcher);
    },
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

    const eventGroups = filterEventGroupsByType(
      eventGroupKeys.length > 0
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

    const partition = partitionTimelineGroups(eventGroups, loaded, descMinId);
    let pending: TimelineRow[] = partition.pending.map(rows.eventGroupRow);
    let rest: TimelineRow[] = partition.rest.map(rows.eventGroupRow);

    if (selectedEventGroup) {
      const lifecycle = partitionTimelineGroups(
        selectedEventGroup.lifecycleGroups,
        loaded,
        descMinId,
      );
      const lifecyclePending = lifecycle.pending.map(rows.groupRow);
      const lifecycleRest = lifecycle.rest.map(rows.groupRow);
      // combineRunRows copies each side backwards when descending, so the
      // header goes last here to come out above its lifecycle rows.
      const expand = (side: TimelineRow[]) =>
        side.flatMap((row): TimelineRow[] => {
          if (row.kind !== 'eventGroup' || row.group !== selectedEventGroup) {
            return [row];
          }
          return reverseSort
            ? [...lifecycleRest, ...lifecyclePending, row]
            : [row, ...lifecyclePending, ...lifecycleRest];
        });
      pending = expand(pending);
      rest = expand(rest);
    }

    const unfilteredCount = pending.length + rest.length;
    if (failedOrPendingOnly) {
      const isVisible = (row: TimelineRow) =>
        row.kind === 'eventGroup' || isFailedOrPendingGroup(row.group);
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
