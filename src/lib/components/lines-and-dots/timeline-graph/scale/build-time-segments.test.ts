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

const describeSegments = (segments: TimeSegment[]) =>
  segments.map(({ kind, timespan }) => [
    kind,
    timespan.startTimeMs,
    timespan.endTimeMs,
  ]);

describe('buildTimeSegments across Runs', () => {
  it('splits an idle gap where one Run hands over to the next', () => {
    const segments = buildTimeSegments({
      workflowTimespan: new Timespan(0, 100),
      groupSpans: [span(0, 10), span(60, 100)],
      runs: [run(0, 40), run(40, 100)],
    });

    expect(describeSegments(segments)).toEqual([
      ['active', 0, 10],
      ['inactive', 10, 40],
      ['inactive', 40, 60],
      ['active', 60, 100],
    ]);
  });

  it('gives the time between one Run closing and the next starting its own segment', () => {
    const segments = buildTimeSegments({
      workflowTimespan: new Timespan(0, 100),
      groupSpans: [span(0, 10), span(70, 100)],
      runs: [run(0, 30), run(50, 100)],
    });

    expect(describeSegments(segments)).toEqual([
      ['active', 0, 10],
      ['inactive', 10, 30],
      ['inactive', 30, 50],
      ['inactive', 50, 70],
      ['active', 70, 100],
    ]);
  });

  it('leaves no empty segment when a Run closes as its last group ends', () => {
    const segments = buildTimeSegments({
      workflowTimespan: new Timespan(0, 100),
      groupSpans: [span(0, 40), span(60, 100)],
      runs: [run(0, 40), run(40, 100)],
    });

    expect(describeSegments(segments)).toEqual([
      ['active', 0, 40],
      ['inactive', 40, 60],
      ['active', 60, 100],
    ]);
  });

  it('ends a pending group or one without an end time at its own Run’s close', () => {
    const segments = buildTimeSegments({
      workflowTimespan: new Timespan(0, 100),
      groupSpans: [span(0, 5, true), span(10, null), span(60, 100)],
      runs: [run(0, 30), run(50, 100)],
    });

    expect(describeSegments(segments)).toEqual([
      ['active', 0, 30],
      ['inactive', 30, 50],
      ['inactive', 50, 60],
      ['active', 60, 100],
    ]);
  });

  it('extends a pending group in the newest Run to the workflow end', () => {
    const segments = buildTimeSegments({
      workflowTimespan: new Timespan(0, 100, { endUnbounded: true }),
      groupSpans: [span(0, 10), span(60, 70, true)],
      runs: [run(0, 40), run(40, undefined)],
    });

    expect(describeSegments(segments)).toEqual([
      ['active', 0, 10],
      ['inactive', 10, 40],
      ['inactive', 40, 60],
      ['active', 60, 100],
    ]);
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

  it('cuts at the next Run’s start when a Run has no close time', () => {
    const segments = buildTimeSegments({
      workflowTimespan: new Timespan(0, 100),
      groupSpans: [span(0, 10), span(60, 70)],
      runs: [run(0, undefined), run(50, 100)],
    });

    expect(describeSegments(segments)).toEqual([
      ['active', 0, 10],
      ['inactive', 10, 50],
      ['inactive', 50, 60],
      ['active', 60, 70],
      ['inactive', 70, 100],
    ]);
  });

  it('builds one Run’s segments when no Run has a start or close time', () => {
    const workflowTimespan = new Timespan(0, 100);
    const groupSpans = [span(0, 10), span(60, 70)];
    const noTimes = { startMs: undefined, closeMs: undefined };

    expect(
      buildTimeSegments({
        workflowTimespan,
        groupSpans,
        runs: [noTimes, noTimes],
      }),
    ).toEqual(buildTimeSegments({ workflowTimespan, groupSpans }));
  });

  it('starts at the range’s start, not the oldest Run’s start', () => {
    const segments = buildTimeSegments({
      workflowTimespan: new Timespan(0, 100),
      groupSpans: [span(20, 30)],
      runs: [run(10, 50), run(50, 100)],
    });

    expect(describeSegments(segments)).toEqual([
      ['inactive', 0, 20],
      ['active', 20, 30],
      ['inactive', 30, 50],
      ['inactive', 50, 100],
    ]);
  });

  it('builds the same segments for a single Run as without Run times', () => {
    const workflowTimespan = new Timespan(0, 100);
    const groupSpans = [span(20, 30), span(50, 60)];

    expect(
      buildTimeSegments({
        workflowTimespan,
        groupSpans,
        runs: [run(10, 90)],
      }),
    ).toEqual(buildTimeSegments({ workflowTimespan, groupSpans }));
  });
});
