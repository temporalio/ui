import { flushSync } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Timespan } from './timespan';
import type { TimeSegment } from './types';
import { iso, T0 } from '../test-helpers/time';

import {
  groupBetween,
  makeTimeline,
} from './test-helpers/make-timeline.svelte';
import type { Timeline } from './timeline.svelte';

describe('Timeline.workflowTimespan', () => {
  it('starts at the earlier of the first event and executionTime', () => {
    const timeline = makeTimeline({
      runs: [
        { workflow: { executionTime: iso(2_000) }, firstEventOffsetMs: 5_000 },
      ],
    });

    expect(timeline.workflowTimespan.startTimeMs).toBe(T0 + 2_000);
    expect(timeline.workflowTimespan.endTimeMs).toBe(T0 + 100_000);
  });

  it('falls back to startTime with no first event or executionTime', () => {
    const timeline = makeTimeline({
      runs: [{ workflow: { executionTime: undefined, startTime: iso(3_000) } }],
    });

    expect(timeline.workflowTimespan.startTimeMs).toBe(T0 + 3_000);
  });

  it('starts at the first event when it precedes startTime and there is no executionTime', () => {
    const timeline = makeTimeline({
      runs: [
        {
          workflow: { executionTime: undefined, startTime: iso(8_000) },
          firstEventOffsetMs: 4_000,
        },
      ],
    });

    expect(timeline.workflowTimespan.startTimeMs).toBe(T0 + 4_000);
  });

  describe('for a delayed workflow whose first event precedes its executionTime', () => {
    const delayedRun = {
      workflow: {
        startTime: iso(1_000),
        executionTime: iso(60_000),
        endTime: '',
      },
      firstEventOffsetMs: 500,
    };

    afterEach(() => {
      vi.useRealTimers();
    });

    it('starts at startTime while waiting for the delay', () => {
      vi.useFakeTimers();
      vi.setSystemTime(T0 + 10_000);
      const timeline = makeTimeline({
        runs: [delayedRun],
        getCurrentTimeMs: () => T0 + 10_000,
      });

      expect(timeline.startTimeMs).toBe(T0 + 1_000);
    });

    it('starts at the first event once the delay has elapsed', () => {
      vi.useFakeTimers();
      vi.setSystemTime(T0 + 90_000);
      const timeline = makeTimeline({
        runs: [delayedRun],
        getCurrentTimeMs: () => T0 + 90_000,
      });

      expect(timeline.startTimeMs).toBe(T0 + 500);
    });
  });

  it('starts and ends at the current time when the workflow has no times', () => {
    const timeline = makeTimeline({
      runs: [
        {
          workflow: {
            executionTime: undefined,
            startTime: undefined,
            endTime: undefined,
          },
        },
      ],
      getCurrentTimeMs: () => T0 + 50_000,
    });

    expect(timeline.workflowTimespan.startTimeMs).toBe(T0 + 50_000);
    expect(timeline.workflowTimespan.endTimeMs).toBe(T0 + 50_000);
    expect(timeline.workflowTimespan.endUnbounded).toBe(true);
  });

  it('is endUnbounded and ends at the current time when the workflow has no end time', () => {
    const timeline = makeTimeline({
      runs: [{ workflow: { endTime: undefined } }],
      getCurrentTimeMs: () => T0 + 75_000,
    });

    expect(timeline.workflowTimespan.endTimeMs).toBe(T0 + 75_000);
    expect(timeline.workflowTimespan.endUnbounded).toBe(true);
  });

  it('clamps the start to the end when every start candidate follows the end', () => {
    const timeline = makeTimeline({
      runs: [
        {
          workflow: { executionTime: iso(110_000), endTime: iso(100_000) },
          firstEventOffsetMs: 120_000,
        },
      ],
    });

    expect(timeline.workflowTimespan.startTimeMs).toBe(T0 + 100_000);
    expect(timeline.workflowTimespan.endTimeMs).toBe(T0 + 100_000);
  });
});

const describeSegments = (segments: TimeSegment[]) =>
  segments.map(({ kind, timespan }) => ({
    kind,
    startMs: timespan.startTimeMs - T0,
    endMs: timespan.endTimeMs - T0,
  }));

const keyOf = (startOffsetMs: number, endOffsetMs: number | 'unbounded') =>
  `${T0 + startOffsetMs}-${endOffsetMs === 'unbounded' ? endOffsetMs : T0 + endOffsetMs}`;

const keysOf = (segments: TimeSegment[]) =>
  segments.map((segment) => segment.timespan.key);

const findSegment = (timeline: Timeline, key: string): TimeSegment => {
  const segment = timeline.segments.find(
    (candidate) => candidate.timespan.key === key,
  );
  if (!segment) {
    throw new Error(`No segment with key ${key}`);
  }
  return segment;
};

// 0–5 idle (5%), 20–60 idle (40%), 70–72 idle (2%), 80–100 idle (20%).
const mixedGapGroups = () => [
  groupBetween(5_000, 20_000),
  groupBetween(60_000, 70_000),
  groupBetween(72_000, 80_000),
];

// 10–50 idle (40%) is collapsible; 60–68 idle (8%) only becomes collapsible
// once the first gap is collapsed (8 / 60 ≥ 10%).
const cascadingGapGroups = () => [
  groupBetween(0, 10_000),
  groupBetween(50_000, 60_000),
  groupBetween(68_000, 100_000),
];

describe('Timeline.segments', () => {
  it('alternates active and idle segments that cover the workflow end to end', () => {
    const timeline = makeTimeline({ getGroups: mixedGapGroups });

    expect(describeSegments(timeline.segments)).toEqual([
      { kind: 'inactive', startMs: 0, endMs: 5_000 },
      { kind: 'active', startMs: 5_000, endMs: 20_000 },
      { kind: 'inactive', startMs: 20_000, endMs: 60_000 },
      { kind: 'active', startMs: 60_000, endMs: 70_000 },
      { kind: 'inactive', startMs: 70_000, endMs: 72_000 },
      { kind: 'active', startMs: 72_000, endMs: 80_000 },
      { kind: 'inactive', startMs: 80_000, endMs: 100_000 },
    ]);
  });

  it('sorts groups, merges overlapping or touching groups, skips groups without a start, and clamps to the workflow', () => {
    const timeline = makeTimeline({
      getGroups: () => [
        groupBetween(50_000, 60_000),
        groupBetween(-5_000, 10_000),
        groupBetween(55_000, 65_000),
        groupBetween(65_000, 70_000),
        groupBetween(null, 30_000),
        groupBetween(90_000, 120_000),
      ],
    });

    expect(describeSegments(timeline.segments)).toEqual([
      { kind: 'active', startMs: 0, endMs: 10_000 },
      { kind: 'inactive', startMs: 10_000, endMs: 50_000 },
      { kind: 'active', startMs: 50_000, endMs: 70_000 },
      { kind: 'inactive', startMs: 70_000, endMs: 90_000 },
      { kind: 'active', startMs: 90_000, endMs: 100_000 },
    ]);
  });

  it('is a single active span while loading', () => {
    const timeline = makeTimeline({ getGroups: mixedGapGroups, loading: true });

    expect(describeSegments(timeline.segments)).toEqual([
      { kind: 'active', startMs: 0, endMs: 100_000 },
    ]);
    expect(timeline.collapsibleSegments).toEqual([]);
    expect(timeline.expandedDurationMs).toBe(100_000);
  });

  it('is empty when the workflow has no duration', () => {
    const timeline = makeTimeline({
      runs: [{ workflow: { endTime: iso(0) } }],
    });

    expect(timeline.segments).toEqual([]);
    expect(timeline.expandedDurationMs).toBe(0);
    expect(timeline.collapsibleSegments).toEqual([]);
  });

  it('extends pending groups to now while a running workflow ticks', () => {
    let nowMs = $state(T0 + 100_000);
    const timeline = makeTimeline({
      runs: [{ workflow: { endTime: '' } }],
      getCurrentTimeMs: () => nowMs,
      getGroups: () => [
        groupBetween(10_000, 20_000),
        groupBetween(30_000, 35_000, true),
        groupBetween(40_000, null),
      ],
    });

    expect(describeSegments(timeline.segments)).toEqual([
      { kind: 'inactive', startMs: 0, endMs: 10_000 },
      { kind: 'active', startMs: 10_000, endMs: 20_000 },
      { kind: 'inactive', startMs: 20_000, endMs: 30_000 },
      { kind: 'active', startMs: 30_000, endMs: 100_000 },
    ]);

    nowMs = T0 + 150_000;
    expect(describeSegments(timeline.segments).at(-1)).toEqual({
      kind: 'active',
      startMs: 30_000,
      endMs: 150_000,
    });
  });

  it('keeps a collapsed trailing idle gap collapsed as the clock ticks', () => {
    let nowMs = $state(T0 + 100_000);
    const timeline = makeTimeline({
      runs: [{ workflow: { endTime: '' } }],
      getCurrentTimeMs: () => nowMs,
      getGroups: () => [groupBetween(0, 50_000)],
    });
    const trailing = findSegment(timeline, keyOf(50_000, 'unbounded'));
    timeline.toggleTimeSegment(trailing);
    expect(timeline.expandedDurationMs).toBe(50_000);

    nowMs = T0 + 120_000;
    const ticked = findSegment(timeline, keyOf(50_000, 'unbounded'));
    expect(ticked.timespan.durationMs).toBe(70_000);
    expect(timeline.isTimeSegmentCollapsed(ticked)).toBe(true);
    expect(timeline.expandedDurationMs).toBe(50_000);
  });
});

describe('Timeline across a Run range', () => {
  it('starts at the oldest Run’s first event', () => {
    const timeline = makeTimeline({
      runs: [
        {
          workflow: { executionTime: iso(5_000), endTime: iso(40_000) },
          firstEventOffsetMs: 2_000,
        },
        {
          workflow: { executionTime: iso(50_000), startTime: iso(50_000) },
          firstEventOffsetMs: 50_000,
        },
      ],
    });

    expect(timeline.workflowTimespan.startTimeMs).toBe(T0 + 2_000);
  });

  it.each([
    { newestEndTime: iso(90_000), endMs: 90_000, endUnbounded: false },
    { newestEndTime: '', endMs: 100_000, endUnbounded: true },
  ])(
    'ends at the newest Run’s end, or now while it runs (endTime "$newestEndTime")',
    ({ newestEndTime, endMs, endUnbounded }) => {
      const timeline = makeTimeline({
        runs: [
          { workflow: { endTime: iso(40_000) } },
          { workflow: { startTime: iso(50_000), endTime: newestEndTime } },
        ],
      });

      expect(timeline.workflowTimespan.endTimeMs).toBe(T0 + endMs);
      expect(timeline.workflowTimespan.endUnbounded).toBe(endUnbounded);
    },
  );

  it('splits idle time where one Run hands over to the next', () => {
    const timeline = makeTimeline({
      runs: [
        { workflow: { endTime: iso(30_000) } },
        { workflow: { startTime: iso(50_000), endTime: iso(100_000) } },
      ],
      getGroups: () => [groupBetween(0, 10_000), groupBetween(70_000, 100_000)],
    });

    expect(describeSegments(timeline.segments)).toEqual([
      { kind: 'active', startMs: 0, endMs: 10_000 },
      { kind: 'inactive', startMs: 10_000, endMs: 30_000 },
      { kind: 'inactive', startMs: 30_000, endMs: 50_000 },
      { kind: 'inactive', startMs: 50_000, endMs: 70_000 },
      { kind: 'active', startMs: 70_000, endMs: 100_000 },
    ]);
  });
});

describe('Timeline collapsing', () => {
  it('only treats idle segments of at least 10% of the expanded duration as collapsible', () => {
    const timeline = makeTimeline({ getGroups: mixedGapGroups });

    expect(timeline.expandedDurationMs).toBe(100_000);
    expect(keysOf(timeline.collapsibleSegments)).toEqual([
      keyOf(20_000, 60_000),
      keyOf(80_000, 100_000),
    ]);
    expect(timeline.hasCollapsibleSegments).toBe(true);
    expect(timeline.allCollapsibleSegmentsCollapsed).toBe(false);
  });

  it('includes an idle segment exactly at the threshold', () => {
    const timeline = makeTimeline({
      getGroups: () => [groupBetween(10_000, 100_000)],
    });

    expect(keysOf(timeline.collapsibleSegments)).toEqual([keyOf(0, 10_000)]);
  });

  it('has nothing collapsible with a single segment', () => {
    const timeline = makeTimeline();

    expect(timeline.segments).toHaveLength(1);
    expect(timeline.collapsibleSegments).toEqual([]);
    expect(timeline.hasCollapsibleSegments).toBe(false);
    expect(timeline.allCollapsibleSegmentsCollapsed).toBe(false);
  });

  it('removes a collapsed segment from the expanded duration and restores it on toggle', () => {
    const timeline = makeTimeline({ getGroups: mixedGapGroups });
    const gap = findSegment(timeline, keyOf(20_000, 60_000));

    timeline.toggleTimeSegment(gap);
    expect(timeline.isTimeSegmentCollapsed(gap)).toBe(true);
    expect(timeline.expandedDurationMs).toBe(60_000);
    expect(timeline.allCollapsibleSegmentsCollapsed).toBe(false);

    timeline.toggleTimeSegment(gap);
    expect(timeline.isTimeSegmentCollapsed(gap)).toBe(false);
    expect(timeline.expandedDurationMs).toBe(100_000);
  });

  it('counts a toggled segment that is not collapsible against the expanded duration without collapsing it', () => {
    const timeline = makeTimeline({ getGroups: mixedGapGroups });
    const shortGap = findSegment(timeline, keyOf(0, 5_000));
    const active = findSegment(timeline, keyOf(5_000, 20_000));

    timeline.toggleTimeSegment(shortGap);
    timeline.toggleTimeSegment(active);
    expect(timeline.expandedDurationMs).toBe(80_000);
    expect(timeline.isTimeSegmentCollapsed(shortGap)).toBe(false);
    expect(timeline.isTimeSegmentCollapsed(active)).toBe(false);
    expect(keysOf(timeline.collapsibleSegments)).toEqual([
      keyOf(20_000, 60_000),
      keyOf(80_000, 100_000),
    ]);
  });

  it('ignores a collapsed key that no longer matches a segment', () => {
    const timeline = makeTimeline({ getGroups: mixedGapGroups });

    timeline.toggleTimeSegment({
      kind: 'inactive',
      timespan: new Timespan(T0 + 20_000, T0 + 59_000),
    });

    expect(timeline.expandedDurationMs).toBe(100_000);
  });

  it('collapses every collapsible segment, including ones that only cross the threshold after others collapse', () => {
    const timeline = makeTimeline({ getGroups: cascadingGapGroups });
    expect(keysOf(timeline.collapsibleSegments)).toEqual([
      keyOf(10_000, 50_000),
    ]);

    timeline.collapseAllSegments();
    expect(keysOf(timeline.collapsibleSegments)).toEqual([
      keyOf(10_000, 50_000),
      keyOf(60_000, 68_000),
    ]);
    expect(timeline.expandedDurationMs).toBe(52_000);
    expect(timeline.allCollapsibleSegmentsCollapsed).toBe(true);

    timeline.expandAllSegments();
    expect(timeline.expandedDurationMs).toBe(100_000);
    expect(keysOf(timeline.collapsibleSegments)).toEqual([
      keyOf(10_000, 50_000),
    ]);
    expect(timeline.allCollapsibleSegmentsCollapsed).toBe(false);
  });

  it('keeps the raw collapsed set as the denominator when one gap is expanded', () => {
    const timeline = makeTimeline({ getGroups: cascadingGapGroups });
    timeline.collapseAllSegments();
    const largeGap = findSegment(timeline, keyOf(10_000, 50_000));
    const smallGap = findSegment(timeline, keyOf(60_000, 68_000));

    timeline.toggleTimeSegment(largeGap);

    expect(timeline.expandedDurationMs).toBe(92_000);
    expect(timeline.isTimeSegmentCollapsible(smallGap)).toBe(false);
    expect(timeline.isTimeSegmentCollapsed(smallGap)).toBe(false);
    expect(keysOf(timeline.collapsibleSegments)).toEqual([
      keyOf(10_000, 50_000),
    ]);
  });

  it('collapses by default once loading finishes, until the user toggles', () => {
    let groups = $state(cascadingGapGroups());
    const timeline = makeTimeline({
      getGroups: () => groups,
      shouldCollapseByDefault: true,
    });
    flushSync();
    expect(timeline.allCollapsibleSegmentsCollapsed).toBe(true);
    expect(timeline.expandedDurationMs).toBe(52_000);

    timeline.toggleTimeSegment(findSegment(timeline, keyOf(10_000, 50_000)));
    groups = [...cascadingGapGroups(), groupBetween(30_000, 31_000)];
    flushSync();
    expect(keysOf(timeline.collapsibleSegments)).toEqual([
      keyOf(10_000, 30_000),
      keyOf(31_000, 50_000),
    ]);
    expect(timeline.allCollapsibleSegmentsCollapsed).toBe(false);
  });

  it('does not collapse by default while loading', () => {
    const timeline = makeTimeline({
      getGroups: cascadingGapGroups,
      loading: true,
      shouldCollapseByDefault: true,
    });
    flushSync();

    expect(timeline.expandedDurationMs).toBe(100_000);
  });
});
