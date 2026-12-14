import type { EventGroup } from '$lib/models/event-groups/event-groups';
import type { TimelineEventGroup } from '$lib/models/event-history/timeline-event-groups';
import type {
  EventGroupOption,
  LazyGroup,
} from '$lib/services/grouped-event-buffer';
import type { WorkflowEvent } from '$lib/types/events';

import type { GroupSpan } from './group-spans';
import { memoizeLast } from './memoize-last';
import type { EventGroupRow, TimelineRow } from './timeline-row';
import {
  combineEventGroupOptions,
  combineRunRows,
  createRunRowBuilder,
  getEventGroupKeysInRange,
  getLoadingGaps,
  type LoadingGap,
  type RowFilters,
  type RunRowBuilder,
  type RunRows,
  type SelectedEventGroup,
} from './timeline-rows';
import { isRunLoaded, type TimelineRun } from './timeline-run';

const NO_FILTERS: RowFilters = {
  eventTypes: undefined,
  failedOrPendingOnly: false,
  eventGroupKeys: [],
};

interface TimelineSourceInit {
  getRuns: () => TimelineRun[];
  getFilters?: () => RowFilters;
  getReverseSort?: () => boolean;
  getEventGroupsVisible?: () => boolean;
}

/**
 * The timeline's view of a Run range: the Runs in chain order (oldest first),
 * their rows, and their status combined.
 */
export class TimelineSource {
  private readonly _getRuns: () => TimelineRun[];
  private readonly _getFilters: () => RowFilters;
  private readonly _getReverseSort: () => boolean;
  private readonly _getEventGroupsVisible: () => boolean;
  private readonly _rowBuilders = new WeakMap<TimelineRun, RunRowBuilder>();

  constructor({
    getRuns,
    getFilters,
    getReverseSort,
    getEventGroupsVisible,
  }: TimelineSourceInit) {
    this._getRuns = getRuns;
    this._getFilters = getFilters ?? (() => NO_FILTERS);
    this._getReverseSort = getReverseSort ?? (() => false);
    this._getEventGroupsVisible = getEventGroupsVisible ?? (() => false);
  }

  readonly runs: TimelineRun[] = $derived.by(() => this._getRuns());
  readonly reverseSort: boolean = $derived.by(() => this._getReverseSort());
  readonly oldestRun: TimelineRun = $derived(this.runs[0]);
  readonly newestRun: TimelineRun = $derived(this.runs[this.runs.length - 1]);

  readonly loading: boolean = $derived(
    this.runs.some((run) => run.status.kind === 'loading'),
  );
  readonly loaded: boolean = $derived(this.runs.every(isRunLoaded));
  readonly latestEventTimeMs: number | undefined = $derived(
    this.newestRun?.latestEventTimeMs,
  );
  readonly firstEventTime: WorkflowEvent['eventTime'] | undefined = $derived(
    this.oldestRun?.firstEventTime,
  );
  readonly hasWorkflowTaskFailedError: boolean = $derived(
    this.runs.some(
      (run) => isRunLoaded(run) && Boolean(run.workflowTaskFailedEvent),
    ),
  );
  resume(): void {
    for (const run of this.runs) {
      run.resume();
    }
  }

  runOf(row: TimelineRow): TimelineRun | undefined {
    return this.runs.find((run) => run.runId === row.runId);
  }

  materializeGroup(row: TimelineRow): EventGroup {
    const run = this.runOf(row);
    return run ? run.materializeGroup(row.group) : (row.group as EventGroup);
  }

  private _rowBuilderFor(run: TimelineRun): RunRowBuilder {
    let builder = this._rowBuilders.get(run);
    if (!builder) {
      builder = createRunRowBuilder(run);
      this._rowBuilders.set(run, builder);
    }
    return builder;
  }

  readonly hasTimelineEventGroups: boolean = $derived(
    this.runs.some((run) => run.timelineEventGroups.length > 0),
  );

  readonly showEventGroups: boolean = $derived.by(
    () => this._getEventGroupsVisible() && this.hasTimelineEventGroups,
  );

  private readonly _combineEventGroupOptions = memoizeLast(
    combineEventGroupOptions,
  );

  /**
   * One option per event group key in the range, labelled from the newest Run
   * that has it. Keeps its identity while no Run's options change.
   */
  readonly eventGroupOptions: EventGroupOption[] = $derived.by(() =>
    this._combineEventGroupOptions(
      ...this.runs.map((run) => run.eventGroupOptions),
    ),
  );

  private readonly _filters: RowFilters = $derived.by(() => {
    const filters = this._getFilters();
    const eventGroupKeys = getEventGroupKeysInRange(
      filters.eventGroupKeys,
      this.runs,
    );
    return eventGroupKeys === filters.eventGroupKeys
      ? filters
      : { ...filters, eventGroupKeys };
  });

  private _selection: SelectedEventGroup | undefined = $state();

  /**
   * A selection whose group has left the rows. It stays closed even if the
   * group comes back. A plain field, so `_runRows` can set it while it runs.
   */
  private _lostSelection: SelectedEventGroup | undefined;

  private _activeSelection(): SelectedEventGroup | undefined {
    const selection = this._selection;
    return selection === this._lostSelection ? undefined : selection;
  }

  private readonly _runRows: RunRows[] = $derived.by(() => {
    const filters = this._filters;
    const selection = this._activeSelection();
    const runRows = this.showEventGroups
      ? this.runs.map((run) =>
          this._rowBuilderFor(run).eventGroupRows(
            filters,
            selection,
            this.reverseSort,
          ),
        )
      : this.runs.map((run) => this._rowBuilderFor(run).groupRows(filters));
    if (selection && !runRows.some((rows) => rows.selectedEventGroup)) {
      this._lostSelection = selection;
    }
    return runRows;
  });

  /** Opens `row`'s event group, or closes it if it is already open. */
  selectEventGroup({ runId, group }: EventGroupRow): void {
    const selection = this._activeSelection();
    const isSelected =
      selection?.runId === runId && selection.key === group.key;
    this._selection = isSelected ? undefined : { runId, key: group.key };
  }

  closeEventGroup(): void {
    this._selection = undefined;
  }

  readonly rows: TimelineRow[] = $derived.by(() =>
    combineRunRows(this._runRows, this.reverseSort),
  );

  private readonly _concatGroupSpans = memoizeLast(
    (...runGroupSpans: GroupSpan[][]): GroupSpan[] => runGroupSpans.flat(),
  );

  /**
   * Every Run's group spans in Run order. Runs in a chain don't overlap, so
   * this is sorted by start time. Keeps its identity while no Run's spans
   * change.
   */
  readonly groupSpans: GroupSpan[] = $derived.by(() => {
    const filters = this._filters;
    return this._concatGroupSpans(
      ...this.runs.map((run) => this._rowBuilderFor(run).groupSpans(filters)),
    );
  });

  readonly selectedEventGroup: TimelineEventGroup<LazyGroup> | undefined =
    $derived(
      this._runRows.find((runRows) => runRows.selectedEventGroup)
        ?.selectedEventGroup,
    );

  /**
   * Skeleton rows for each Run still loading and an error row for each Run
   * that failed. Event-group rows have no gaps.
   */
  readonly loadingGaps: LoadingGap[] = $derived.by(() =>
    this.showEventGroups
      ? []
      : getLoadingGaps(this.runs, this._runRows, this.reverseSort),
  );
}
