import { flushSync } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { LazyGroup } from '$lib/services/grouped-event-buffer';
import type { WorkflowEvents } from '$lib/types/events';
import type { WorkflowExecution } from '$lib/types/workflows';

import { Timespan } from './timespan';
import type { TimeSegment } from './types';
import { buildGroupSpans } from '../source/group-spans';
import type { TimelineRun } from '../source/timeline-run';

import { Timeline } from './timeline.svelte';

const T0 = Date.UTC(2022, 0, 1, 0, 0, 0);
const iso = (offsetMs: number): string => new Date(T0 + offsetMs).toISOString();

function makeTimeline({
  fullEventHistory = [],
  currentTimeMs = T0 + 100_000,
  getCurrentTimeMs = () => currentTimeMs,
  workflow,
  lazyGroups = [],
  getLazyGroups = () => lazyGroups,
  loading = false,
  shouldCollapseByDefault = false,
}: {
  fullEventHistory?: WorkflowEvents;
  currentTimeMs?: number;
  getCurrentTimeMs?: () => number;
  workflow?: Partial<WorkflowExecution>;
  lazyGroups?: LazyGroup[];
  getLazyGroups?: () => LazyGroup[];
  loading?: boolean;
  shouldCollapseByDefault?: boolean;
} = {}): Timeline {
  const resolvedWorkflow = {
    executionTime: iso(0),
    startTime: iso(0),
    endTime: iso(100_000),
    ...workflow,
  } as unknown as WorkflowExecution;

  const run = {
    workflow: resolvedWorkflow,
    firstEventTime: fullEventHistory[0]?.eventTime,
  } as unknown as TimelineRun;

  return new Timeline({
    getSource: () => ({
      runs: [run],
      oldestRun: run,
      newestRun: run,
      groupSpans: buildGroupSpans(getLazyGroups()),
      loading,
    }),
    getCurrentTimeMs,
    getShouldCollapseByDefault: () => shouldCollapseByDefault,
  });
}

const eventAt = (offsetMs: number) =>
  ({ eventTime: iso(offsetMs) }) as unknown as WorkflowEvents[number];

describe('Timeline.workflowTimespan', () => {
  it('starts at the earliest of the event history and executionTime', () => {
    const cleanup = $effect.root(() => {
      const timeline = makeTimeline({
        fullEventHistory: [eventAt(5_000), eventAt(20_000)],
        workflow: { executionTime: iso(2_000) },
      });
      expect(timeline.workflowTimespan.startTimeMs).toBe(T0 + 2_000);
      expect(timeline.workflowTimespan.endTimeMs).toBe(T0 + 100_000);
    });
    cleanup();
  });

  it('does not throw and falls back to startTime when executionTime is missing', () => {
    const cleanup = $effect.root(() => {
      const timeline = makeTimeline({
        fullEventHistory: [],
        workflow: { executionTime: undefined, startTime: iso(3_000) },
      });
      expect(() => timeline.workflowTimespan).not.toThrow();
      expect(timeline.workflowTimespan.startTimeMs).toBe(T0 + 3_000);
    });
    cleanup();
  });

  it('uses event times when executionTime is missing but history exists', () => {
    const cleanup = $effect.root(() => {
      const timeline = makeTimeline({
        fullEventHistory: [eventAt(4_000), eventAt(9_000)],
        workflow: { executionTime: undefined, startTime: iso(8_000) },
      });
      // earliest event (4s) precedes startTime (8s)
      expect(timeline.workflowTimespan.startTimeMs).toBe(T0 + 4_000);
    });
    cleanup();
  });

  describe('for a delayed workflow whose first event precedes its executionTime', () => {
    const delayedWorkflow = {
      startTime: iso(1_000),
      executionTime: iso(60_000),
      endTime: '',
    };

    afterEach(() => {
      vi.useRealTimers();
    });

    it('starts at startTime while waiting for the delay', () => {
      vi.useFakeTimers();
      vi.setSystemTime(T0 + 10_000);
      const cleanup = $effect.root(() => {
        const timeline = makeTimeline({
          fullEventHistory: [eventAt(500)],
          currentTimeMs: T0 + 10_000,
          workflow: delayedWorkflow,
        });
        expect(timeline.startTimeMs).toBe(T0 + 1_000);
        expect(timeline.workflowTimespan.startTimeMs).toBe(T0 + 1_000);
      });
      cleanup();
    });

    it('starts at the first event once the delay has elapsed', () => {
      vi.useFakeTimers();
      vi.setSystemTime(T0 + 90_000);
      const cleanup = $effect.root(() => {
        const timeline = makeTimeline({
          fullEventHistory: [eventAt(500)],
          currentTimeMs: T0 + 90_000,
          workflow: delayedWorkflow,
        });
        expect(timeline.startTimeMs).toBe(T0 + 500);
      });
      cleanup();
    });
  });

  it('falls back to the end time when no start time can be derived', () => {
    const cleanup = $effect.root(() => {
      const timeline = makeTimeline({
        fullEventHistory: [],
        currentTimeMs: T0 + 50_000,
        workflow: {
          executionTime: undefined,
          startTime: undefined,
          endTime: undefined,
        },
      });
      expect(() => timeline.workflowTimespan).not.toThrow();
      // end falls back to the current time, and start falls back to end
      expect(timeline.workflowTimespan.startTimeMs).toBe(T0 + 50_000);
      expect(timeline.workflowTimespan.endTimeMs).toBe(T0 + 50_000);
      expect(timeline.workflowTimespan.endUnbounded).toBe(true);
    });
    cleanup();
  });

  it('is endUnbounded and ends at the current time when the workflow has no end time', () => {
    const cleanup = $effect.root(() => {
      const timeline = makeTimeline({
        currentTimeMs: T0 + 75_000,
        workflow: { endTime: undefined },
      });
      expect(timeline.workflowTimespan.endTimeMs).toBe(T0 + 75_000);
      expect(timeline.workflowTimespan.endUnbounded).toBe(true);
    });
    cleanup();
  });

  it('clamps start to end instead of throwing when an event precedes no valid bound but follows the end', () => {
    const cleanup = $effect.root(() => {
      const timeline = makeTimeline({
        fullEventHistory: [eventAt(120_000)],
        workflow: { executionTime: iso(110_000), endTime: iso(100_000) },
      });
      expect(() => timeline.workflowTimespan).not.toThrow();
      expect(timeline.workflowTimespan.startTimeMs).toBe(T0 + 100_000);
      expect(timeline.workflowTimespan.endTimeMs).toBe(T0 + 100_000);
    });
    cleanup();
  });
});

const groupBetween = (
  startOffsetMs: number | null,
  endOffsetMs: number | null,
  isPending = false,
): LazyGroup =>
  ({
    initialEvent: {
      eventTime: startOffsetMs === null ? undefined : iso(startOffsetMs),
    },
    lastEvent: {
      eventTime: endOffsetMs === null ? undefined : iso(endOffsetMs),
    },
    isPending,
  }) as unknown as LazyGroup;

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
    const cleanup = $effect.root(() => {
      const timeline = makeTimeline({ lazyGroups: mixedGapGroups() });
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
    cleanup();
  });

  it('sorts groups, merges overlapping or touching groups, skips groups without a start, and clamps to the workflow', () => {
    const cleanup = $effect.root(() => {
      const timeline = makeTimeline({
        lazyGroups: [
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
    cleanup();
  });

  it('is a single active span while loading', () => {
    const cleanup = $effect.root(() => {
      const timeline = makeTimeline({
        lazyGroups: mixedGapGroups(),
        loading: true,
      });
      expect(describeSegments(timeline.segments)).toEqual([
        { kind: 'active', startMs: 0, endMs: 100_000 },
      ]);
      expect(timeline.collapsibleSegments).toEqual([]);
      expect(timeline.expandedDurationMs).toBe(100_000);
    });
    cleanup();
  });

  it('is empty when the workflow has no duration', () => {
    const cleanup = $effect.root(() => {
      const timeline = makeTimeline({ workflow: { endTime: iso(0) } });
      expect(timeline.segments).toEqual([]);
      expect(timeline.expandedDurationMs).toBe(0);
      expect(timeline.collapsibleSegments).toEqual([]);
    });
    cleanup();
  });

  it('extends pending groups to now and keeps the trailing idle key stable while a running workflow ticks', () => {
    let nowMs = $state(T0 + 100_000);
    const cleanup = $effect.root(() => {
      const timeline = makeTimeline({
        workflow: { endTime: '' },
        getCurrentTimeMs: () => nowMs,
        lazyGroups: [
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
    cleanup();
  });

  it('keeps a collapsed trailing idle gap collapsed as the clock ticks', () => {
    let nowMs = $state(T0 + 100_000);
    const cleanup = $effect.root(() => {
      const timeline = makeTimeline({
        workflow: { endTime: '' },
        getCurrentTimeMs: () => nowMs,
        lazyGroups: [groupBetween(0, 50_000)],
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
    cleanup();
  });
});

describe('Timeline collapsing', () => {
  it('only treats idle segments of at least 10% of the expanded duration as collapsible', () => {
    const cleanup = $effect.root(() => {
      const timeline = makeTimeline({ lazyGroups: mixedGapGroups() });
      expect(timeline.expandedDurationMs).toBe(100_000);
      expect(keysOf(timeline.collapsibleSegments)).toEqual([
        keyOf(20_000, 60_000),
        keyOf(80_000, 100_000),
      ]);
      expect(timeline.hasCollapsibleSegments).toBe(true);
      expect(timeline.allCollapsibleSegmentsCollapsed).toBe(false);
    });
    cleanup();
  });

  it('includes an idle segment exactly at the threshold', () => {
    const cleanup = $effect.root(() => {
      const timeline = makeTimeline({
        lazyGroups: [groupBetween(10_000, 100_000)],
      });
      expect(keysOf(timeline.collapsibleSegments)).toEqual([keyOf(0, 10_000)]);
    });
    cleanup();
  });

  it('has nothing collapsible with a single segment', () => {
    const cleanup = $effect.root(() => {
      const timeline = makeTimeline();
      expect(timeline.segments).toHaveLength(1);
      expect(timeline.collapsibleSegments).toEqual([]);
      expect(timeline.hasCollapsibleSegments).toBe(false);
      expect(timeline.allCollapsibleSegmentsCollapsed).toBe(false);
    });
    cleanup();
  });

  it('removes a collapsed segment from the expanded duration and restores it on toggle', () => {
    const cleanup = $effect.root(() => {
      const timeline = makeTimeline({ lazyGroups: mixedGapGroups() });
      const gap = findSegment(timeline, keyOf(20_000, 60_000));

      timeline.toggleTimeSegment(gap);
      expect(timeline.isTimeSegmentCollapsed(gap)).toBe(true);
      expect(timeline.expandedDurationMs).toBe(60_000);
      expect(timeline.allCollapsibleSegmentsCollapsed).toBe(false);

      timeline.toggleTimeSegment(gap);
      expect(timeline.isTimeSegmentCollapsed(gap)).toBe(false);
      expect(timeline.expandedDurationMs).toBe(100_000);
    });
    cleanup();
  });

  it('counts a toggled segment that is not collapsible against the expanded duration without collapsing it', () => {
    const cleanup = $effect.root(() => {
      const timeline = makeTimeline({ lazyGroups: mixedGapGroups() });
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
    cleanup();
  });

  it('ignores a collapsed key that no longer matches a segment', () => {
    const cleanup = $effect.root(() => {
      const timeline = makeTimeline({ lazyGroups: mixedGapGroups() });
      timeline.toggleTimeSegment({
        kind: 'inactive',
        timespan: new Timespan(T0 + 20_000, T0 + 59_000),
      });
      expect(timeline.expandedDurationMs).toBe(100_000);
    });
    cleanup();
  });

  it('collapses every collapsible segment, including ones that only cross the threshold after others collapse', () => {
    const cleanup = $effect.root(() => {
      const timeline = makeTimeline({ lazyGroups: cascadingGapGroups() });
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
    cleanup();
  });

  it('keeps the raw collapsed set as the denominator when one gap is expanded', () => {
    const cleanup = $effect.root(() => {
      const timeline = makeTimeline({ lazyGroups: cascadingGapGroups() });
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
    cleanup();
  });

  it('collapses by default once loading finishes, until the user toggles', () => {
    let lazyGroups = $state(cascadingGapGroups());
    const cleanup = $effect.root(() => {
      const timeline = makeTimeline({
        getLazyGroups: () => lazyGroups,
        shouldCollapseByDefault: true,
      });
      flushSync();
      expect(timeline.allCollapsibleSegmentsCollapsed).toBe(true);
      expect(timeline.expandedDurationMs).toBe(52_000);

      timeline.toggleTimeSegment(findSegment(timeline, keyOf(10_000, 50_000)));
      lazyGroups = [...cascadingGapGroups(), groupBetween(30_000, 31_000)];
      flushSync();
      expect(keysOf(timeline.collapsibleSegments)).toEqual([
        keyOf(10_000, 30_000),
        keyOf(31_000, 50_000),
      ]);
      expect(timeline.allCollapsibleSegmentsCollapsed).toBe(false);
    });
    cleanup();
  });

  it('does not collapse by default while loading', () => {
    const cleanup = $effect.root(() => {
      const timeline = makeTimeline({
        lazyGroups: cascadingGapGroups(),
        loading: true,
        shouldCollapseByDefault: true,
      });
      flushSync();
      expect(timeline.expandedDurationMs).toBe(100_000);
    });
    cleanup();
  });
});
