import { describe, expect, it } from 'vitest';

import { IconLink } from '$lib/io/icon';
import type { LazyGroup } from '$lib/services/grouped-event-buffer';
import type { WorkflowExecution } from '$lib/types/workflows';

import { getRunBoundaries, getRunSegments } from './run-boundaries';
import { buildGroupSpans } from '../rows/group-spans';
import type { RunBoundaryMarker, TimelineRun } from '../rows/timeline-run';
import { TimelineScale } from '../scale/timeline-scale.svelte';
import { Timeline } from '../scale/timeline.svelte';
import { Viewport } from '../scale/viewport.svelte';

const T0 = Date.UTC(2022, 0, 1, 0, 0, 0);
const iso = (offsetMs: number): string => new Date(T0 + offsetMs).toISOString();
const WIDTH_PX = 1_000;
const COLLAPSED_PX = 48;

const groupBetween = (startOffsetMs: number, endOffsetMs: number): LazyGroup =>
  ({
    initialEvent: { eventTime: iso(startOffsetMs) },
    lastEvent: { eventTime: iso(endOffsetMs) },
    isPending: false,
  }) as unknown as LazyGroup;

const marker: RunBoundaryMarker = {
  kind: 'continuedAsNew',
  icon: IconLink,
  label: 'Continued as new',
};

type AxisRun = Pick<TimelineRun, 'runId' | 'workflow' | 'boundaryMarker'>;

const axisRun = (
  runId: string,
  startOffsetMs: number,
  endOffsetMs: number,
): AxisRun => ({
  runId,
  workflow: {
    runId,
    executionTime: iso(startOffsetMs),
    startTime: iso(startOffsetMs),
    endTime: iso(endOffsetMs),
  } as unknown as WorkflowExecution,
  boundaryMarker: runId === 'run-a' ? null : marker,
});

/** run-a 0–10s, idle until 50s, then run-b 50–60s and run-c 60–100s. */
const threeRuns = (runBStartOffsetMs = 50_000) => ({
  runs: [
    axisRun('run-a', 0, 10_000),
    axisRun('run-b', runBStartOffsetMs, 60_000),
    axisRun('run-c', 60_000, 100_000),
  ],
  groups: [
    groupBetween(0, 10_000),
    groupBetween(50_000, 60_000),
    groupBetween(60_000, 100_000),
  ],
});

const withScale = (
  { runs, groups }: { runs: AxisRun[]; groups: LazyGroup[] },
  check: (built: { scale: TimelineScale; timeline: Timeline }) => void,
) => {
  const cleanup = $effect.root(() => {
    const timeline = new Timeline({
      getSource: () => ({
        runs: runs as TimelineRun[],
        firstEventTime: undefined,
        oldestRun: runs[0] as TimelineRun,
        newestRun: runs[runs.length - 1] as TimelineRun,
        groupSpans: buildGroupSpans(groups),
        loading: false,
      }),
      getCurrentTimeMs: () => T0 + 100_000,
    });
    const viewport = new Viewport({
      startTimeMs: 0,
      endTimeMs: 0,
      widthPx: WIDTH_PX,
    });
    const scale = new TimelineScale({
      timeline,
      viewport,
      getCollapsedPx: () => COLLAPSED_PX,
    });
    check({ scale, timeline });
  });
  cleanup();
};

const collapseInterRunGap = (timeline: Timeline) => {
  const gap = timeline.collapsibleSegments.find(
    (segment) =>
      segment.timespan.startTimeMs === T0 + 10_000 &&
      segment.timespan.endTimeMs === T0 + 50_000,
  );
  if (!gap) {
    throw new Error('No collapsible gap between run-a and run-b');
  }
  timeline.toggleTimeSegment(gap);
};

const rounded = <T extends object>(entries: T[]) =>
  entries.map((entry) =>
    Object.fromEntries(
      Object.entries(entry).map(([key, value]) => [
        key,
        typeof value === 'number' ? Number(value.toFixed(3)) : value,
      ]),
    ),
  );

describe('getRunBoundaries', () => {
  it('places a boundary at each Run start after the first', () => {
    const range = threeRuns();
    withScale(range, ({ scale }) => {
      expect(rounded(getRunBoundaries(range.runs, scale))).toEqual([
        { runId: 'run-b', px: 500, marker },
        { runId: 'run-c', px: 600, marker },
      ]);
    });
  });

  it('draws a boundary at the edge of a collapsed gap between Runs', () => {
    const range = threeRuns();
    withScale(range, ({ scale, timeline }) => {
      collapseInterRunGap(timeline);
      const expandedPxPerMs = (WIDTH_PX - COLLAPSED_PX) / 60_000;
      const gapEndPx = 10_000 * expandedPxPerMs + COLLAPSED_PX;

      expect(rounded(getRunBoundaries(range.runs, scale))).toEqual(
        rounded([
          { runId: 'run-b', px: gapEndPx, marker },
          {
            runId: 'run-c',
            px: gapEndPx + 10_000 * expandedPxPerMs,
            marker,
          },
        ]),
      );
    });
  });

  it('draws a boundary between the collapsed idle time on either side of it', () => {
    const range = threeRuns(30_000);
    withScale(range, ({ scale, timeline }) => {
      const idleBeforeRunB = timeline.collapsibleSegments.filter(
        ({ timespan }) =>
          timespan.startTimeMs >= T0 + 10_000 &&
          timespan.endTimeMs <= T0 + 50_000,
      );
      expect(
        idleBeforeRunB.map(({ timespan }) => [
          timespan.startTimeMs - T0,
          timespan.endTimeMs - T0,
        ]),
      ).toEqual([
        [10_000, 30_000],
        [30_000, 50_000],
      ]);

      for (const segment of idleBeforeRunB) {
        timeline.toggleTimeSegment(segment);
      }
      const runAEndPx = (10_000 * (WIDTH_PX - 2 * COLLAPSED_PX)) / 60_000;

      const [runB] = getRunBoundaries(range.runs, scale);
      expect(runB.px).toBeCloseTo(runAEndPx + COLLAPSED_PX, 6);
    });
  });

  it('has no boundary for a range of one', () => {
    const range = {
      runs: [axisRun('run-a', 0, 100_000)],
      groups: [groupBetween(0, 100_000)],
    };
    withScale(range, ({ scale }) => {
      expect(getRunBoundaries(range.runs, scale)).toEqual([]);
    });
  });
});

describe('getRunSegments', () => {
  it('spans each Run from its start to its close, leaving gaps empty', () => {
    const range = threeRuns();
    withScale(range, ({ scale }) => {
      expect(
        rounded(
          getRunSegments(range.runs, scale, WIDTH_PX).map(
            ({ runId, startPx, endPx }) => ({ runId, startPx, endPx }),
          ),
        ),
      ).toEqual([
        { runId: 'run-a', startPx: 0, endPx: 100 },
        { runId: 'run-b', startPx: 500, endPx: 600 },
        { runId: 'run-c', startPx: 600, endPx: WIDTH_PX },
      ]);
    });
  });

  it('follows a collapsed gap between Runs', () => {
    const range = threeRuns();
    withScale(range, ({ scale, timeline }) => {
      collapseInterRunGap(timeline);
      const expandedPxPerMs = (WIDTH_PX - COLLAPSED_PX) / 60_000;
      const runAEndPx = 10_000 * expandedPxPerMs;
      const runBStartPx = runAEndPx + COLLAPSED_PX;

      expect(
        rounded(
          getRunSegments(range.runs, scale, WIDTH_PX).map(
            ({ runId, startPx, endPx }) => ({ runId, startPx, endPx }),
          ),
        ),
      ).toEqual(
        rounded([
          { runId: 'run-a', startPx: 0, endPx: runAEndPx },
          {
            runId: 'run-b',
            startPx: runBStartPx,
            endPx: runBStartPx + 10_000 * expandedPxPerMs,
          },
          {
            runId: 'run-c',
            startPx: runBStartPx + 10_000 * expandedPxPerMs,
            endPx: WIDTH_PX,
          },
        ]),
      );
    });
  });

  it('spans the whole width for a range of one', () => {
    const range = {
      runs: [axisRun('run-a', 0, 100_000)],
      groups: [groupBetween(0, 100_000)],
    };
    withScale(range, ({ scale }) => {
      expect(
        getRunSegments(range.runs, scale, WIDTH_PX).map(
          ({ startPx, endPx }) => ({ startPx, endPx }),
        ),
      ).toEqual([{ startPx: 0, endPx: WIDTH_PX }]);
    });
  });
});
