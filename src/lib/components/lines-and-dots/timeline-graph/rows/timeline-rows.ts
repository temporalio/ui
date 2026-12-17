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

type RowSides = { pending: TimelineRow[]; rest: TimelineRow[] };

/** The selected event group and the lifecycle rows that go below its header. */
export type ExpandedEventGroup = {
  group: TimelineEventGroup<LazyGroup>;
  lifecycleRows: RowSides;
};

/**
 * One Run's rows in event order, split into pending and the rest. Sort is
 * applied only when Runs' rows are combined.
 */
export type RunRows = RowSides & {
  unfilteredCount: number;
  expandedEventGroup?: ExpandedEventGroup;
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

function appendInOrder(
  combined: TimelineRow[],
  { pending, rest }: RowSides,
  reverseSort: boolean,
  expanded: ExpandedEventGroup | undefined,
): void {
  for (const side of [pending, rest]) {
    for (let step = 0; step < side.length; step++) {
      const row = side[reverseSort ? side.length - 1 - step : step];
      combined.push(row);
      if (
        expanded &&
        row.kind === 'eventGroup' &&
        row.group === expanded.group
      ) {
        appendInOrder(combined, expanded.lifecycleRows, reverseSort, undefined);
      }
    }
  }
}

/**
 * Every Run's rows in on-screen order, top row first, one section per Run:
 * the Run's pending rows, then the rest. Descending walks the Runs newest
 * first and each side of a Run backwards, so the newest row comes first. A
 * selected event group's lifecycle rows follow its header, in the same order.
 */
export function combineRunRows(
  runRows: RunRows[],
  reverseSort: boolean,
): TimelineRow[] {
  const combined: TimelineRow[] = [];
  for (const runIndex of sectionOrder(runRows.length, reverseSort)) {
    const rows = runRows[runIndex];
    appendInOrder(combined, rows, reverseSort, rows.expandedEventGroup);
  }
  return combined;
}

function sectionOrder(runCount: number, reverseSort: boolean): number[] {
  const runIndexes = [...Array(runCount).keys()];
  return reverseSort ? runIndexes.reverse() : runIndexes;
}

export type LoadingGapKind = 'loading' | 'error';

/**
 * Where a Run that isn't loaded shows it: skeleton rows for the part still
 * loading, or one error row once its load has failed for good.
 */
export type LoadingGap = {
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
 * A Run's part of the timeline: its header row above the row at
 * `firstRowIndex`, and its loading gap while it isn't loaded.
 */
export type RunSection = {
  runId: string;
  firstRowIndex: number;
  gap?: LoadingGap;
};

const rowCountOf = ({ pending, rest, expandedEventGroup }: RunRows) =>
  pending.length +
  rest.length +
  (expandedEventGroup?.group.lifecycleGroups.length ?? 0);

/**
 * Each Run's section, in on-screen order, at row indexes of `combineRunRows`'
 * output. A Run with no rows and no gap has no section, unless no Run has
 * either: then every Run has one.
 *
 * A Run's gap sits between its rows from the ascending cursor and its rows from
 * the descending cursor. With no descending page yet every loaded row is from
 * the ascending cursor, so the gap goes below them ascending and above them
 * descending.
 */
export function getRunSections(
  runs: TimelineRun[],
  runRows: RunRows[],
  { reverseSort, showGaps }: { reverseSort: boolean; showGaps: boolean },
): RunSection[] {
  const gapSizes = runs.map((run, runIndex) =>
    showGaps ? getGapSize(run.status, runRows[runIndex]) : undefined,
  );
  const isEmpty = (runIndex: number) =>
    rowCountOf(runRows[runIndex]) === 0 && !gapSizes[runIndex];
  const showEmptyRuns = runs.every((_, runIndex) => isEmpty(runIndex));

  const sections: RunSection[] = [];
  let firstRowIndex = 0;
  for (const runIndex of sectionOrder(runs.length, reverseSort)) {
    if (isEmpty(runIndex) && !showEmptyRuns) {
      continue;
    }
    const run = runs[runIndex];
    const rows = runRows[runIndex];
    const section: RunSection = { runId: run.runId, firstRowIndex };
    const size = gapSizes[runIndex];
    if (size) {
      const ascendingCount = countAscendingCursorRows(
        rows.rest,
        descMinIdOf(run.status),
      );
      section.gap = {
        index:
          firstRowIndex +
          rows.pending.length +
          (reverseSort ? rows.rest.length - ascendingCount : ascendingCount),
        ...size,
      };
    }
    sections.push(section);
    firstRowIndex += rowCountOf(rows);
  }
  return sections;
}

/** Where the selected event group's header and last lifecycle row are. */
export type SelectedEventGroupRows = {
  headerIndex: number;
  bottomIndex: number;
};

/**
 * The selected event group's rows in `combineRunRows`' output. Its lifecycle
 * rows, already filtered, sit directly below its header in both sorts.
 */
export function getSelectedEventGroupRows(
  rows: TimelineRow[],
  selectedEventGroup: TimelineEventGroup<LazyGroup> | undefined,
): SelectedEventGroupRows | undefined {
  if (!selectedEventGroup) {
    return undefined;
  }
  const headerIndex = rows.findIndex(
    (row) => row.kind === 'eventGroup' && row.group === selectedEventGroup,
  );
  if (headerIndex < 0) {
    return undefined;
  }
  return {
    headerIndex,
    bottomIndex: headerIndex + selectedEventGroup.lifecycleGroups.length,
  };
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
    return { pending, rest, unfilteredCount: categoryGroups.length };
  }

  const filteredEventGroups = memoizeLast(
    (
      timelineEventGroups: TimelineEventGroup<LazyGroup>[],
      eventTypes: EventTypeCategory[] | undefined,
      failedOrPendingOnly: boolean,
      eventGroupKeys: readonly EventGroupKey[],
    ) =>
      filterEventGroupsByType(
        eventGroupKeys.length > 0
          ? timelineEventGroups.filter((group) =>
              eventGroupKeys.includes(group.key),
            )
          : timelineEventGroups,
        (lifecycleGroup) =>
          (!eventTypes || eventTypes.includes(lifecycleGroup.category)) &&
          (!failedOrPendingOnly || isFailedOrPendingGroup(lifecycleGroup)),
      ),
  );

  const buildEventGroupRows = memoizeLast(
    (
      eventGroups: TimelineEventGroup<LazyGroup>[],
      loaded: boolean,
      descMinId: number,
      selectedKey: EventGroupKey | undefined,
    ): RunRows => {
      const partition = partitionTimelineGroups(eventGroups, loaded, descMinId);
      const pending = partition.pending.map(rows.eventGroupRow);
      const rest = partition.rest.map(rows.eventGroupRow);
      const selectedGroup =
        selectedKey === undefined
          ? undefined
          : eventGroups.find((group) => group.key === selectedKey);
      if (!selectedGroup) {
        return { pending, rest, unfilteredCount: pending.length + rest.length };
      }
      const lifecycle = partitionTimelineGroups(
        selectedGroup.lifecycleGroups,
        loaded,
        descMinId,
      );
      return {
        pending,
        rest,
        unfilteredCount:
          pending.length + rest.length + selectedGroup.lifecycleGroups.length,
        expandedEventGroup: {
          group: selectedGroup,
          lifecycleRows: {
            pending: lifecycle.pending.map(rows.groupRow),
            rest: lifecycle.rest.map(rows.groupRow),
          },
        },
      };
    },
  );

  function eventGroupRows(
    { eventTypes, failedOrPendingOnly, eventGroupKeys }: RowFilters,
    selection: SelectedEventGroup | undefined,
  ): RunRows {
    return buildEventGroupRows(
      filteredEventGroups(
        run.timelineEventGroups,
        eventTypes,
        failedOrPendingOnly,
        eventGroupKeys,
      ),
      isRunLoaded(run),
      descMinIdOf(run.status),
      selection?.runId === run.runId ? selection.key : undefined,
    );
  }

  return { groupRows, eventGroupRows, groupSpans };
}
