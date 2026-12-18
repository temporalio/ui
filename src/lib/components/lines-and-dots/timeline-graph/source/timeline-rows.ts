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
 * `eventGroupKeys` is compared by identity. Pass it through
 * `getEventGroupKeysInRange` first: a Run with none of the keys has no rows.
 */
export type RowFilters = {
  eventTypes: EventTypeCategory[] | undefined;
  failedOrPendingOnly: boolean;
  eventGroupKeys: readonly EventGroupKey[];
};

export type SelectedEventGroup = { runId: string; key: EventGroupKey };

type Partition<T> = { pending: T[]; rest: T[] };

type ExpandedEventGroup = {
  group: TimelineEventGroup<LazyGroup>;
  lifecycleRows: Partition<TimelineRow>;
};

/** In event order. Sort is applied only when Runs' rows are combined. */
export type RunRows = Partition<TimelineRow> & {
  /** Rows before filtering, to size the loading gap. Unset for event groups. */
  unfilteredCount?: number;
  expandedEventGroup?: ExpandedEventGroup;
};

type PartitionableGroup = {
  isPending: boolean;
  initialEvent: { id: string };
};

/**
 * Pending groups are lifted to the top. While loading, an open group below
 * `descMinId` may only be missing its later events, so it stays in place
 * rather than jumping once they arrive.
 */
const partitionTimelineGroups = <T extends PartitionableGroup>(
  groups: T[],
  loaded: boolean,
  descMinId: number,
): Partition<T> => {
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

function partitionRows<Group extends PartitionableGroup, Row>(
  groups: Group[],
  loaded: boolean,
  descMinId: number,
  toRow: (group: Group) => Row,
): Partition<Row> {
  const { pending, rest } = partitionTimelineGroups(groups, loaded, descMinId);
  return { pending: pending.map(toRow), rest: rest.map(toRow) };
}

function filterGroupsByCategory(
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
 * Drops `keys` when no Run has any of them, so every row shows. Returns `keys`
 * or a shared empty array to keep identity stable.
 */
export function getEventGroupKeysInRange(
  keys: readonly EventGroupKey[],
  runs: TimelineRun[],
): readonly EventGroupKey[] {
  if (keys.length === 0) {
    return NO_EVENT_GROUP_KEYS;
  }
  const hasAnyKey = runs.some((run) =>
    run.history.eventGroupOptions.some(({ group }) => keys.includes(group.key)),
  );
  return hasAnyKey ? keys : NO_EVENT_GROUP_KEYS;
}

/**
 * Runs are given oldest first. Each key is labelled from the newest Run that
 * has it, with event counts summed across Runs.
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
  { pending, rest }: Partition<TimelineRow>,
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
 * Top row first, one section per Run with its pending rows first. Descending
 * reverses both the Runs and each section's rows.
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

export type LoadingGap = {
  kind: LoadingGapKind;
  index: number;
  rowCount: number;
};

const GROUPS_PER_EVENT = 0.5;
const ROW_COUNT_WITHOUT_ESTIMATE = 50;

function estimateUnloadedRowCount(
  { pending, rest, unfilteredCount = 0 }: RunRows,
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

// Uses `initialEvent.id`: a timer's or signal's group ID can point at an
// earlier event.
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
 * A Run whose rows are all filtered out gets no section, unless no Run has
 * rows. A Run with no groups yet, such as one waiting out its first workflow
 * task backoff, keeps its section. A Run's gap sits between the rows its
 * ascending and descending cursors loaded.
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
  const isFilteredOut = (runIndex: number) =>
    isEmpty(runIndex) &&
    runs[runIndex].history.lazyGroupsWithoutWorkflowTasks.length > 0;

  const sections: RunSection[] = [];
  let firstRowIndex = 0;
  for (const runIndex of sectionOrder(runs.length, reverseSort)) {
    if (isFilteredOut(runIndex) && !showEmptyRuns) {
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

export type SelectedEventGroupRows = {
  headerIndex: number;
  bottomIndex: number;
};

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

/** Each step is memoized, so an unchanged Run returns the same rows. */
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
          ? run.history.eventGroupMatcher(eventGroupKeys)
          : undefined;
      if (eventGroupKeys.length > 0 && !eventGroupMatcher) {
        return [];
      }
      return filterGroupsByCategory(lazyGroups, eventTypes, eventGroupMatcher);
    },
  );

  const statusFilteredGroups = memoizeLast(getFailedOrPendingGroups<LazyGroup>);

  const partitionGroupRows = memoizeLast(
    (groups: LazyGroup[], loaded: boolean, descMinId: number) =>
      partitionRows(groups, loaded, descMinId, rows.groupRow),
  );

  const groupSpansOf = memoizeLast(buildGroupSpans);

  const categoryFiltered = ({ eventTypes, eventGroupKeys }: RowFilters) =>
    categoryFilteredGroups(
      run.history.lazyGroupsWithoutWorkflowTasks,
      eventTypes,
      eventGroupKeys,
    );

  // Not narrowed by the failed-or-pending filter, so the scale ignores it.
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
      const { pending, rest } = partitionRows(
        eventGroups,
        loaded,
        descMinId,
        rows.eventGroupRow,
      );
      const selectedGroup =
        selectedKey === undefined
          ? undefined
          : eventGroups.find((group) => group.key === selectedKey);
      return {
        pending,
        rest,
        expandedEventGroup: selectedGroup && {
          group: selectedGroup,
          lifecycleRows: partitionRows(
            selectedGroup.lifecycleGroups,
            loaded,
            descMinId,
            rows.groupRow,
          ),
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
        run.history.timelineEventGroups,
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
