import type { EventGroup } from '$lib/models/event-groups/event-groups';
import type { TimelineEventGroup } from '$lib/models/event-history/timeline-event-groups';
import type {
  EventGroupOption,
  LazyGroup,
} from '$lib/services/grouped-event-buffer';
import type { WorkflowEvent } from '$lib/types/events';

import type { GroupSpan } from './group-spans';
import { memoizeLast } from './memoize-last';
import type { TimelineRow } from './timeline-row';
import {
  combineEventGroupOptions,
  combineRunRows,
  createRunRowBuilder,
  getEventGroupKeysInRange,
  getRunSections,
  getSelectedEventGroupRows,
  type RowFilters,
  type RunRowBuilder,
  type RunRows,
  type RunSection,
  type SelectedEventGroup,
  type SelectedEventGroupRows,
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
  getEventGroupSelection?: () => SelectedEventGroup | undefined;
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
  private readonly _getEventGroupSelection: () =>
    | SelectedEventGroup
    | undefined;
  private readonly _rowBuilders = new WeakMap<TimelineRun, RunRowBuilder>();

  constructor({
    getRuns,
    getFilters,
    getReverseSort,
    getEventGroupsVisible,
    getEventGroupSelection,
  }: TimelineSourceInit) {
    this._getRuns = getRuns;
    this._getFilters = getFilters ?? (() => NO_FILTERS);
    this._getReverseSort = getReverseSort ?? (() => false);
    this._getEventGroupsVisible = getEventGroupsVisible ?? (() => false);
    this._getEventGroupSelection = getEventGroupSelection ?? (() => undefined);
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

  readonly hasUserDefinedEventGroups: boolean = $derived(
    this.runs.some((run) => run.hasUserDefinedEventGroups),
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

  private readonly _runRows: RunRows[] = $derived.by(() => {
    const filters = this._filters;
    if (!this.showEventGroups) {
      return this.runs.map((run) =>
        this._rowBuilderFor(run).groupRows(filters),
      );
    }
    const selection = this._getEventGroupSelection();
    return this.runs.map((run) =>
      this._rowBuilderFor(run).eventGroupRows(
        filters,
        selection,
        this.reverseSort,
      ),
    );
  });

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
   * The selected event group's header and last lifecycle row in `rows`, with
   * its lifecycle rows between them.
   */
  readonly selectedEventGroupRows: SelectedEventGroupRows | undefined =
    $derived.by(() =>
      getSelectedEventGroupRows(this.rows, this.selectedEventGroup),
    );

  /**
   * One section per Run with rows or a gap, in on-screen order. A Run whose
   * rows are all filtered out has none. A Run still loading has a gap of
   * skeleton rows, and a Run that failed has a gap of one error row.
   * Event-group rows have no gaps.
   */
  readonly runSections: RunSection[] = $derived.by(() =>
    getRunSections(this.runs, this._runRows, {
      reverseSort: this.reverseSort,
      showGaps: !this.showEventGroups,
    }),
  );
}
