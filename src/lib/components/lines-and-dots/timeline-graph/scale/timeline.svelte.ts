import { isWorkflowDelayed } from '$lib/utilities/delayed-workflows';
import { validTimeToDate } from '$lib/utilities/format-time';
import { isNotNullish } from '$lib/utilities/type-predicates';

import { buildTimeSegments, type RunTimes } from './build-time-segments';
import { Timespan } from './timespan';
import type { TimeSegment, TimeSegmentKey } from './types';
import type { TimelineSource } from '../rows/timeline-source.svelte';

const DEFAULT_DURATION_THRESHOLD_RATIO = 0.1;

// The start time lets lookups binary-search the segments instead of building
// every segment's key.
interface CollapsedSegment {
  key: TimeSegmentKey;
  startTimeMs: number;
}

const hasKey = (
  collapsedSegments: readonly CollapsedSegment[],
  key: TimeSegmentKey,
): boolean => collapsedSegments.some((collapsed) => collapsed.key === key);

function isCollapsibleAt(
  segment: TimeSegment,
  expandedDurationMs: number,
  durationThresholdRatio: number,
): boolean {
  return (
    segment.kind === 'inactive' &&
    expandedDurationMs > 0 &&
    segment.timespan.durationMs / expandedDurationMs >= durationThresholdRatio
  );
}

// Segments are contiguous and their start times strictly increase.
function findSegmentStartingAt(
  segments: TimeSegment[],
  startTimeMs: number,
): TimeSegment | undefined {
  let low = 0;
  let high = segments.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const midStartTimeMs = segments[mid].timespan.startTimeMs;
    if (midStartTimeMs === startTimeMs) {
      return segments[mid];
    }
    if (midStartTimeMs < startTimeMs) {
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return undefined;
}

type TimelineSourceView = Pick<
  TimelineSource,
  | 'runs'
  | 'firstEventTime'
  | 'oldestRun'
  | 'newestRun'
  | 'groupSpans'
  | 'loading'
>;

const timeMsOf = (time: string | null | undefined): number | undefined =>
  time ? validTimeToDate(time).getTime() : undefined;

interface TimelineInit {
  getSource: () => TimelineSourceView;
  getCurrentTimeMs: () => number;
  getDurationThresholdRatio?: () => number;
  getShouldCollapseByDefault?: () => boolean;
}

export class Timeline {
  private _collapsedSegments = $state.raw<readonly CollapsedSegment[]>([]);
  private _hasUserToggled = false;

  private _getSource: () => TimelineSourceView;
  private _getCurrentTimeMs: () => number;
  private _getDurationThresholdRatio: () => number;
  private _getShouldCollapseByDefault: () => boolean;

  constructor({
    getSource,
    getCurrentTimeMs,
    getDurationThresholdRatio,
    getShouldCollapseByDefault,
  }: TimelineInit) {
    this._getSource = getSource;
    this._getCurrentTimeMs = getCurrentTimeMs;
    this._getDurationThresholdRatio =
      getDurationThresholdRatio ?? (() => DEFAULT_DURATION_THRESHOLD_RATIO);
    this._getShouldCollapseByDefault =
      getShouldCollapseByDefault ?? (() => false);

    // Finalize once the fetch completes: releasing the freeze (see `segments`)
    // builds the real segment set, and collapsing the idle gaps by default is
    // the same lifecycle moment — both key off the loading→done transition.
    // While loading, `segments` is a single span so this is a no-op anyway.
    $effect(() => {
      if (!this._loading && this._getShouldCollapseByDefault()) {
        this.collapseAllSegmentsByDefault();
      }
    });
  }

  private readonly _loading = $derived.by(() => this._getSource().loading);
  readonly oldestWorkflow = $derived.by(
    () => this._getSource().oldestRun.workflow,
  );
  readonly newestWorkflow = $derived.by(
    () => this._getSource().newestRun.workflow,
  );
  private readonly _endUnbounded = $derived(!this.newestWorkflow.endTime);

  private readonly _endMs = $derived.by(() => {
    // `||` not `??`: a running workflow's endTime is often an empty string, not
    // null — fall back to "now" so validTimeToDate doesn't throw on "".
    const end = this.newestWorkflow.endTime || this._getCurrentTimeMs();
    return validTimeToDate(end).getTime();
  });

  readonly startTimeMs = $derived.by(() => {
    const firstEventTime = this._getSource().firstEventTime;

    const startCandidates = [
      firstEventTime,
      this.oldestWorkflow.executionTime,
    ].filter(isNotNullish);

    const earliestStartTime = startCandidates.length
      ? Math.min(
          ...startCandidates.map((time) => validTimeToDate(time).getTime()),
        )
      : undefined;

    const start =
      (isWorkflowDelayed(this.oldestWorkflow) && this.oldestWorkflow.startTime
        ? this.oldestWorkflow.startTime
        : earliestStartTime) ??
      this.oldestWorkflow.startTime ??
      this._endMs;

    return Math.min(validTimeToDate(start).getTime(), this._endMs);
  });

  // Primitive-number deriveds above so the Timespan (and everything downstream)
  // only rebuilds when a boundary actually changes, not on every streamed event.
  readonly workflowTimespan = $derived.by(
    () =>
      new Timespan(this.startTimeMs, this._endMs, {
        endUnbounded: this._endUnbounded,
      }),
  );

  // Parsed by the caller so a clock tick, which only moves the end, skips
  // re-parsing every group's event times.
  private readonly _groupSpans = $derived.by(
    () => this._getSource().groupSpans,
  );

  private readonly _runTimes = $derived.by<RunTimes[]>(() =>
    this._getSource().runs.map(({ workflow }) => ({
      startMs: timeMsOf(workflow.startTime),
      closeMs: timeMsOf(workflow.endTime),
    })),
  );

  readonly segments = $derived.by<TimeSegment[]>(() => {
    // While history is still streaming, the event-derived gaps shift on every
    // page, which reprojects every already-placed event and forces a full-canvas
    // repaint each frame. Hold a single linear span until the fetch completes,
    // then build the real segmented scale once (one reflow instead of ~1/page).
    if (this._loading) {
      return [{ kind: 'active', timespan: this.workflowTimespan }];
    }
    return buildTimeSegments({
      workflowTimespan: this.workflowTimespan,
      groupSpans: this._groupSpans,
      runs: this._runTimes,
    });
  });

  // Raw membership (not isTimeSegmentCollapsed): the guarded check reads this
  // value so it'd be circular, and using raw membership keeps the denominator
  // stable so expanding one gap can't cascade borderline gaps open.
  readonly expandedDurationMs = $derived.by(() => {
    const segments = this.segments;
    const first = segments[0];
    const last = segments[segments.length - 1];
    if (!first || !last) {
      return 0;
    }

    let collapsedDurationMs = 0;
    for (const { key, startTimeMs } of this._collapsedSegments) {
      const segment = findSegmentStartingAt(segments, startTimeMs);
      if (segment?.timespan.key === key) {
        collapsedDurationMs += segment.timespan.durationMs;
      }
    }

    return (
      last.timespan.endTimeMs - first.timespan.startTimeMs - collapsedDurationMs
    );
  });

  isTimeSegmentCollapsible(segment: TimeSegment): boolean {
    if (this.segments.length <= 1) {
      return false;
    }

    return isCollapsibleAt(
      segment,
      this.expandedDurationMs,
      this._getDurationThresholdRatio(),
    );
  }

  // Ignores collapsibility: a segment toggled while collapsible stays marked
  // after it drops below the threshold.
  isTimeSegmentMarkedCollapsed(segment: TimeSegment): boolean {
    return hasKey(this._collapsedSegments, segment.timespan.key);
  }

  isTimeSegmentCollapsed(segment: TimeSegment): boolean {
    return (
      this.isTimeSegmentMarkedCollapsed(segment) &&
      this.isTimeSegmentCollapsible(segment)
    );
  }

  readonly collapsibleSegmentIndexes = $derived.by<number[]>(() => {
    const segments = this.segments;
    if (segments.length <= 1) {
      return [];
    }

    const expandedDurationMs = this.expandedDurationMs;
    const durationThresholdRatio = this._getDurationThresholdRatio();
    const indexes: number[] = [];
    for (let i = 0; i < segments.length; i++) {
      if (
        isCollapsibleAt(segments[i], expandedDurationMs, durationThresholdRatio)
      ) {
        indexes.push(i);
      }
    }
    return indexes;
  });

  readonly collapsibleSegments = $derived(
    this.collapsibleSegmentIndexes.map((index) => this.segments[index]),
  );

  readonly hasCollapsibleSegments = $derived(
    this.collapsibleSegments.length > 0,
  );

  readonly allCollapsibleSegmentsCollapsed = $derived(
    this.hasCollapsibleSegments &&
      this.collapsibleSegments.every((segment) =>
        this.isTimeSegmentCollapsed(segment),
      ),
  );

  toggleTimeSegment(segment: TimeSegment): void {
    this._hasUserToggled = true;
    const { key, startTimeMs } = segment.timespan;
    this._collapsedSegments = hasKey(this._collapsedSegments, key)
      ? this._collapsedSegments.filter((collapsed) => collapsed.key !== key)
      : [...this._collapsedSegments, { key, startTimeMs }];
  }

  expandAllSegments(): void {
    this._hasUserToggled = true;
    if (this._collapsedSegments.length === 0) {
      return;
    }
    this._collapsedSegments = [];
  }

  collapseAllSegments(): void {
    this._hasUserToggled = true;
    this._collapseAllSegments();
  }

  collapseAllSegmentsByDefault(): void {
    if (this._hasUserToggled) return;
    this._collapseAllSegments();
  }

  private _collapseAllSegments(): void {
    // Doesn't set _hasUserToggled — only public methods do.
    const segments = this.segments;
    if (segments.length <= 1) {
      return;
    }

    const durationThresholdRatio = this._getDurationThresholdRatio();
    const collapsedSegments = [...this._collapsedSegments];
    let expandedDurationMs = this.expandedDurationMs;

    // Loops because collapsing shrinks expandedDurationMs, which can push more
    // segments past the threshold.
    let collapsedInPass = true;
    while (collapsedInPass) {
      collapsedInPass = false;
      for (const segment of segments) {
        if (
          !isCollapsibleAt(segment, expandedDurationMs, durationThresholdRatio)
        ) {
          continue;
        }
        const { key, startTimeMs, durationMs } = segment.timespan;
        if (hasKey(collapsedSegments, key)) {
          continue;
        }
        collapsedSegments.push({ key, startTimeMs });
        expandedDurationMs -= durationMs;
        collapsedInPass = true;
      }
    }

    if (collapsedSegments.length > this._collapsedSegments.length) {
      this._collapsedSegments = collapsedSegments;
    }
  }
}
