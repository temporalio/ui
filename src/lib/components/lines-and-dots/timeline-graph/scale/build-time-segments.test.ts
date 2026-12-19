import { describe, expect, it } from 'vitest';

import { buildTimeSegments, type RunTimes } from './build-time-segments';
import { Timespan } from './timespan';
import type { TimeSegment } from './types';
import type { GroupSpan } from '../source/group-spans';

const span = (
  startMs: number,
  lastEventMs: number | null,
  isPending = false,
): GroupSpan => ({ startMs, lastEventMs, isPending });

const run = (startMs: number, closeMs: number | undefined): RunTimes => ({
  startMs,
  closeMs,
});

const NO_TIMES: RunTimes = { startMs: undefined, closeMs: undefined };

const describeSegments = (segments: TimeSegment[]) =>
  segments.map(({ kind, timespan }) => [
    kind,
    timespan.startTimeMs,
    timespan.endTimeMs,
  ]);

describe('buildTimeSegments', () => {
  it.each<{
    name: string;
    groupSpans: GroupSpan[];
    runs: RunTimes[];
    endUnbounded?: boolean;
    expected: [string, number, number][];
  }>([
    {
      name: 'splits an idle gap where one Run hands over to the next',
      groupSpans: [span(0, 10), span(60, 100)],
      runs: [run(0, 40), run(40, 100)],
      expected: [
        ['active', 0, 10],
        ['inactive', 10, 40],
        ['inactive', 40, 60],
        ['active', 60, 100],
      ],
    },
    {
      name: 'gives the time between one Run closing and the next starting its own segment',
      groupSpans: [span(0, 10), span(70, 100)],
      runs: [run(0, 30), run(50, 100)],
      expected: [
        ['active', 0, 10],
        ['inactive', 10, 30],
        ['inactive', 30, 50],
        ['inactive', 50, 70],
        ['active', 70, 100],
      ],
    },
    {
      name: 'leaves no empty segment when a Run closes as its last group ends',
      groupSpans: [span(0, 40), span(60, 100)],
      runs: [run(0, 40), run(40, 100)],
      expected: [
        ['active', 0, 40],
        ['inactive', 40, 60],
        ['active', 60, 100],
      ],
    },
    {
      name: 'ends a pending group or one without an end time at its own Run’s close',
      groupSpans: [span(0, 5, true), span(10, null), span(60, 100)],
      runs: [run(0, 30), run(50, 100)],
      expected: [
        ['active', 0, 30],
        ['inactive', 30, 50],
        ['inactive', 50, 60],
        ['active', 60, 100],
      ],
    },
    {
      name: 'extends a pending group in the newest Run to the workflow end',
      groupSpans: [span(0, 10), span(60, 70, true)],
      runs: [run(0, 40), run(40, undefined)],
      endUnbounded: true,
      expected: [
        ['active', 0, 10],
        ['inactive', 10, 40],
        ['inactive', 40, 60],
        ['active', 60, 100],
      ],
    },
    {
      name: 'cuts at the next Run’s start when a Run has no close time',
      groupSpans: [span(0, 10), span(60, 70)],
      runs: [run(0, undefined), run(50, 100)],
      expected: [
        ['active', 0, 10],
        ['inactive', 10, 50],
        ['inactive', 50, 60],
        ['active', 60, 70],
        ['inactive', 70, 100],
      ],
    },
    {
      name: 'starts at the range’s start, not the oldest Run’s start',
      groupSpans: [span(20, 30)],
      runs: [run(10, 50), run(50, 100)],
      expected: [
        ['inactive', 0, 20],
        ['active', 20, 30],
        ['inactive', 30, 50],
        ['inactive', 50, 100],
      ],
    },
    {
      name: 'does not split idle time when no Run has a start or close time',
      groupSpans: [span(0, 10), span(60, 70)],
      runs: [NO_TIMES, NO_TIMES],
      expected: [
        ['active', 0, 10],
        ['inactive', 10, 60],
        ['active', 60, 70],
        ['inactive', 70, 100],
      ],
    },
    {
      name: 'does not split idle time for a single Run',
      groupSpans: [span(20, 30), span(50, 60)],
      runs: [run(10, 90)],
      expected: [
        ['inactive', 0, 20],
        ['active', 20, 30],
        ['inactive', 30, 50],
        ['active', 50, 60],
        ['inactive', 60, 100],
      ],
    },
  ])('$name', ({ groupSpans, runs, endUnbounded, expected }) => {
    const segments = buildTimeSegments({
      workflowTimespan: new Timespan(0, 100, { endUnbounded }),
      groupSpans,
      runs,
    });

    expect(describeSegments(segments)).toEqual(expected);
  });

  it('keeps the trailing idle end unbounded only on its last piece', () => {
    const segments = buildTimeSegments({
      workflowTimespan: new Timespan(0, 100, { endUnbounded: true }),
      groupSpans: [span(0, 10)],
      runs: [run(0, 40), run(40, undefined)],
    });

    expect(describeSegments(segments)).toEqual([
      ['active', 0, 10],
      ['inactive', 10, 40],
      ['inactive', 40, 100],
    ]);
    expect(segments.map(({ timespan }) => timespan.endUnbounded)).toEqual([
      false,
      false,
      true,
    ]);
  });
});
