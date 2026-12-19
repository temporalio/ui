import { describe, expect, it } from 'vitest';

import type { WorkflowExecution } from '$lib/types/workflows';

import { getRunHeaders } from './run-headers';
import type { RunHeaderPlacement } from '../layout/timeline-layout';
import { iso, T0 } from '../test-helpers/time';

const WIDTH_PX = 1_000;

/** 100 ms per px, from T0. */
const scale = { project: (timeMs: number) => (timeMs - T0) / 100 };

const run = (
  runId: string,
  startOffsetMs: number | undefined,
  endOffsetMs: number | undefined,
) => ({
  runId,
  workflow: {
    runId,
    startTime: startOffsetMs === undefined ? undefined : iso(startOffsetMs),
    endTime: endOffsetMs === undefined ? undefined : iso(endOffsetMs),
  } as unknown as WorkflowExecution,
});

type TestRun = ReturnType<typeof run>;

const placementsOf = (runs: TestRun[]): RunHeaderPlacement[] =>
  runs.map(({ runId }, index) => ({ runId, y: index, headingTop: null }));

const spansOf = (runs: TestRun[], placements = placementsOf(runs)) =>
  getRunHeaders(runs, placements, scale, WIDTH_PX).map(
    ({ runId, startPx, endPx }) => ({ runId, startPx, endPx }),
  );

describe('getRunHeaders', () => {
  it.each<[string, TestRun[], [string, number, number][]]>([
    [
      'spans each Run from its start to its close, leaving the time between Runs empty',
      [
        run('a', 0, 10_000),
        run('b', 50_000, 60_000),
        run('c', 60_000, 100_000),
      ],
      [
        ['a', 0, 100],
        ['b', 500, 600],
        ['c', 600, 1_000],
      ],
    ],
    [
      'starts the oldest Run at the timeline’s start',
      [run('a', 20_000, 30_000), run('b', 50_000, 100_000)],
      [
        ['a', 0, 300],
        ['b', 500, 1_000],
      ],
    ],
    [
      'ends the newest Run at the timeline’s end',
      [run('a', 0, 50_000)],
      [['a', 0, 1_000]],
    ],
    [
      'ends a Run without an end time where the next Run starts',
      [run('a', 0, undefined), run('b', 50_000, 100_000)],
      [
        ['a', 0, 500],
        ['b', 500, 1_000],
      ],
    ],
    [
      'starts a Run without a start time where the previous Run ends',
      [
        run('a', 0, 10_000),
        run('b', undefined, 60_000),
        run('c', 60_000, 100_000),
      ],
      [
        ['a', 0, 100],
        ['b', 100, 600],
        ['c', 600, 1_000],
      ],
    ],
    [
      'never ends a Run before it starts',
      [
        run('a', 0, 10_000),
        run('b', 50_000, 40_000),
        run('c', 60_000, 100_000),
      ],
      [
        ['a', 0, 100],
        ['b', 500, 500],
        ['c', 600, 1_000],
      ],
    ],
  ])('%s', (_, runs, expected) => {
    expect(spansOf(runs)).toEqual(
      expected.map(([runId, startPx, endPx]) => ({ runId, startPx, endPx })),
    );
  });

  const threeRuns = () => [
    run('a', 0, 10_000),
    run('b', 50_000, 60_000),
    run('c', 60_000, 100_000),
  ];

  it('lists headers in on-screen order, each on its Run’s placement', () => {
    const headers = getRunHeaders(
      threeRuns(),
      [
        { runId: 'c', y: 20, headingTop: 0 },
        { runId: 'b', y: 50, headingTop: 30 },
        { runId: 'a', y: 80, headingTop: 60 },
      ],
      scale,
      WIDTH_PX,
    );

    expect(
      headers.map(({ runId, startPx, endPx, y, headingTop }) => ({
        runId,
        startPx,
        endPx,
        y,
        headingTop,
      })),
    ).toEqual([
      { runId: 'c', startPx: 600, endPx: 1_000, y: 20, headingTop: 0 },
      { runId: 'b', startPx: 500, endPx: 600, y: 50, headingTop: 30 },
      { runId: 'a', startPx: 0, endPx: 100, y: 80, headingTop: 60 },
    ]);
  });

  it('leaves out a Run without a placement, keeping the others’ spans', () => {
    expect(
      spansOf(threeRuns(), [{ runId: 'c', y: 20, headingTop: null }]),
    ).toEqual([{ runId: 'c', startPx: 600, endPx: 1_000 }]);
  });
});
