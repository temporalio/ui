import { describe, expect, it } from 'vitest';

import type { LazyGroup } from '$lib/services/grouped-event-buffer';
import type { WorkflowExecution } from '$lib/types/workflows';

import { getRunHeaders } from './run-headers';
import { TimelineScale } from '../scale/timeline-scale.svelte';
import { Timeline } from '../scale/timeline.svelte';
import { Viewport } from '../scale/viewport.svelte';
import { buildGroupSpans } from '../source/group-spans';
import type { TimelineRun } from '../source/timeline-run';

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

type AxisRun = Pick<TimelineRun, 'runId' | 'workflow'>;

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

const placementsOf = (runs: AxisRun[]) =>
  runs.map(({ runId }, index) => ({ runId, y: index }));

describe('getRunHeaders', () => {
  it('spans each Run from its start to its close, leaving gaps empty', () => {
    const range = threeRuns();
    withScale(range, ({ scale }) => {
      expect(
        rounded(
          getRunHeaders(
            range.runs,
            placementsOf(range.runs),
            scale,
            WIDTH_PX,
          ).map(({ runId, startPx, endPx }) => ({ runId, startPx, endPx })),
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
          getRunHeaders(
            range.runs,
            placementsOf(range.runs),
            scale,
            WIDTH_PX,
          ).map(({ runId, startPx, endPx }) => ({ runId, startPx, endPx })),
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
        getRunHeaders(
          range.runs,
          placementsOf(range.runs),
          scale,
          WIDTH_PX,
        ).map(({ startPx, endPx }) => ({ startPx, endPx })),
      ).toEqual([{ startPx: 0, endPx: WIDTH_PX }]);
    });
  });
});

describe('getRunHeaders placement', () => {
  const range = threeRuns();

  it("places each Run on its Run's header row", () => {
    withScale(range, ({ scale }) => {
      const runHeaders = getRunHeaders(
        range.runs,
        [
          { runId: 'run-c', y: 20 },
          { runId: 'run-b', y: 50 },
          { runId: 'run-a', y: 80 },
        ],
        scale,
        WIDTH_PX,
      );
      expect(runHeaders.map(({ runId, y }) => ({ runId, y }))).toEqual([
        { runId: 'run-a', y: 80 },
        { runId: 'run-b', y: 50 },
        { runId: 'run-c', y: 20 },
      ]);
    });
  });

  it('leaves out a Run without a header row, keeping the others in place', () => {
    withScale(range, ({ scale }) => {
      const runHeaders = getRunHeaders(
        range.runs,
        [{ runId: 'run-c', y: 20 }],
        scale,
        WIDTH_PX,
      );
      expect(
        rounded(
          runHeaders.map(({ runId, startPx, endPx }) => ({
            runId,
            startPx,
            endPx,
          })),
        ),
      ).toEqual([{ runId: 'run-c', startPx: 600, endPx: WIDTH_PX }]);
    });
  });
});
