import type { TimeSegment } from './types';

import type { Timeline } from './timeline.svelte';
import type { Viewport } from './viewport.svelte';

/**
 * A collapsible segment, or a run of adjacent segments that aren't collapsible.
 * Runs share one px/ms factor, so merging them keeps projection unchanged.
 */
export interface ScaledSegment {
  key: string;
  startTimeMs: number;
  endTimeMs: number;
  startPx: number;
  endPx: number;
  isCollapsed: boolean;
  isCollapsible: boolean;
}

const DEFAULT_COLLAPSED_WIDTH_PX = 48;

export class TimelineScale {
  private _timeline: Timeline;
  private _viewport: Viewport;
  private _getCollapsedPx: () => number;

  constructor(init: {
    timeline: Timeline;
    viewport: Viewport;
    getCollapsedPx?: () => number;
  }) {
    this._timeline = init.timeline;
    this._viewport = init.viewport;
    this._getCollapsedPx =
      init.getCollapsedPx ?? (() => DEFAULT_COLLAPSED_WIDTH_PX);
  }

  readonly segments = $derived.by<ScaledSegment[]>(() =>
    buildScaledSegments({
      segments: this._timeline.segments,
      collapsibleSegmentIndexes: this._timeline.collapsibleSegmentIndexes,
      isMarkedCollapsed: (segment) =>
        this._timeline.isTimeSegmentMarkedCollapsed(segment),
      widthPx: this._viewport.widthPx,
      collapsedPx: this._getCollapsedPx(),
    }),
  );

  project(timeMs: number): number {
    const segments = this.segments;
    if (!segments.length) {
      return 0;
    }

    const first = segments[0];
    const last = segments[segments.length - 1];

    if (timeMs <= first.startTimeMs) {
      return first.startPx;
    }

    if (timeMs >= last.endTimeMs) {
      return last.endPx;
    }

    // Binary search (segments are contiguous + time-sorted); project runs per
    // event point on every mounting row.
    const segment =
      segments[firstIndexReaching(segments, (seg) => seg.endTimeMs, timeMs)];
    const durationMs = segment.endTimeMs - segment.startTimeMs || 1;
    const ratio = (timeMs - segment.startTimeMs) / durationMs;
    return segment.startPx + ratio * (segment.endPx - segment.startPx);
  }

  unproject(px: number): number {
    const segments = this.segments;
    if (!segments.length) {
      return 0;
    }

    const first = segments[0];
    const last = segments[segments.length - 1];

    if (px <= first.startPx) {
      return first.startTimeMs;
    }

    if (px >= last.endPx) {
      return last.endTimeMs;
    }

    const segment =
      segments[firstIndexReaching(segments, (seg) => seg.endPx, px)];
    const widthPx = segment.endPx - segment.startPx || 1;
    const ratio = (px - segment.startPx) / widthPx;
    return (
      segment.startTimeMs + ratio * (segment.endTimeMs - segment.startTimeMs)
    );
  }
}

// First index whose accessor value is >= target. Assumes the accessor is
// non-decreasing across segments (true for both endTimeMs and endPx).
function firstIndexReaching(
  segments: ScaledSegment[],
  end: (segment: ScaledSegment) => number,
  target: number,
): number {
  let low = 0;
  let high = segments.length - 1;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (end(segments[mid]) < target) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }
  return low;
}

type UnscaledSegment = Omit<ScaledSegment, 'startPx' | 'endPx'>;

function mergeSegments(
  segments: TimeSegment[],
  collapsibleSegmentIndexes: number[],
  isMarkedCollapsed: (segment: TimeSegment) => boolean,
): UnscaledSegment[] {
  const merged: UnscaledSegment[] = [];
  let runStartIndex = 0;

  const pushRunEndingBefore = (endIndex: number) => {
    if (endIndex <= runStartIndex) {
      return;
    }
    const first = segments[runStartIndex].timespan;
    merged.push({
      key: first.key,
      startTimeMs: first.startTimeMs,
      endTimeMs: segments[endIndex - 1].timespan.endTimeMs,
      isCollapsed: false,
      isCollapsible: false,
    });
  };

  for (const index of collapsibleSegmentIndexes) {
    pushRunEndingBefore(index);
    const segment = segments[index];
    merged.push({
      key: segment.timespan.key,
      startTimeMs: segment.timespan.startTimeMs,
      endTimeMs: segment.timespan.endTimeMs,
      isCollapsed: isMarkedCollapsed(segment),
      isCollapsible: true,
    });
    runStartIndex = index + 1;
  }
  pushRunEndingBefore(segments.length);

  return merged;
}

function buildScaledSegments({
  segments,
  collapsibleSegmentIndexes,
  isMarkedCollapsed,
  widthPx,
  collapsedPx,
}: {
  segments: TimeSegment[];
  collapsibleSegmentIndexes: number[];
  isMarkedCollapsed: (segment: TimeSegment) => boolean;
  widthPx: number;
  collapsedPx: number;
}): ScaledSegment[] {
  const merged = mergeSegments(
    segments,
    collapsibleSegmentIndexes,
    isMarkedCollapsed,
  );

  let collapsedTotalPx = 0;
  let expandedDurationMs = 0;
  for (const segment of merged) {
    if (segment.isCollapsed) {
      collapsedTotalPx += collapsedPx;
    } else {
      expandedDurationMs += segment.endTimeMs - segment.startTimeMs;
    }
  }

  const availablePx = Math.max(widthPx - collapsedTotalPx, 0);
  let cursorPx = 0;

  return merged.map((segment) => {
    const segmentWidthPx = segment.isCollapsed
      ? collapsedPx
      : expandedDurationMs > 0
        ? ((segment.endTimeMs - segment.startTimeMs) / expandedDurationMs) *
          availablePx
        : 0;
    const startPx = cursorPx;
    cursorPx += segmentWidthPx;
    return { ...segment, startPx, endPx: cursorPx };
  });
}
