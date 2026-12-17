import { Timespan } from './timespan';
import type { TimeSegment } from './types';
import type { GroupSpan } from '../rows/group-spans';

/** When one Run of the range started and closed, if known. */
export interface RunTimes {
  startMs: number | undefined;
  closeMs: number | undefined;
}

interface ActiveSpan {
  startMs: number;
  endMs: number;
}

/** A pending group, or one without an end time, runs until its Run ends. */
function getGroupEndMs(groupSpan: GroupSpan, runEndMs: number): number {
  if (groupSpan.lastEventMs === null || groupSpan.isPending) {
    return runEndMs;
  }
  return Math.min(groupSpan.lastEventMs, runEndMs);
}

/**
 * Where one Run hands over to the next: each Run's close and the next Run's
 * start. Idle time never spans these, so every Run's idle time collapses on its
 * own.
 */
function getRunHandoverTimesMs(
  runs: readonly RunTimes[],
  workflowTimespan: Timespan,
): number[] {
  const handoverTimesMs: number[] = [];
  for (const [index, run] of runs.entries()) {
    if (index > 0 && run.startMs !== undefined) {
      handoverTimesMs.push(run.startMs);
    }
    if (index < runs.length - 1 && run.closeMs !== undefined) {
      handoverTimesMs.push(run.closeMs);
    }
  }
  return [...new Set(handoverTimesMs)]
    .filter(
      (timeMs) =>
        timeMs > workflowTimespan.startTimeMs &&
        timeMs < workflowTimespan.endTimeMs,
    )
    .sort((a, b) => a - b);
}

/**
 * Merged spans of group activity. A group ends no later than its own Run's
 * close, so a pending group or one without an end time doesn't run on into
 * later Runs.
 */
function getActiveSpans(
  groupSpans: GroupSpan[],
  runs: readonly RunTimes[],
  workflowTimespan: Timespan,
): ActiveSpan[] {
  const { startTimeMs: workflowStartMs, endTimeMs: workflowEndMs } =
    workflowTimespan;
  const activeSpans: ActiveSpan[] = [];

  let runIndex = 0;
  for (const groupSpan of groupSpans) {
    while (
      runIndex < runs.length - 1 &&
      (runs[runIndex + 1].startMs ?? Infinity) <= groupSpan.startMs
    ) {
      runIndex++;
    }
    const isNewestRun = runIndex >= runs.length - 1;
    const runEndMs = isNewestRun
      ? workflowEndMs
      : Math.min(runs[runIndex].closeMs ?? workflowEndMs, workflowEndMs);

    const groupStartMs = workflowTimespan.clamp(groupSpan.startMs);
    const groupEndMs = Math.max(
      getGroupEndMs(groupSpan, runEndMs),
      workflowStartMs,
    );

    if (groupEndMs <= groupStartMs) {
      continue;
    }

    const previous = activeSpans.at(-1);
    if (previous && groupStartMs <= previous.endMs) {
      previous.endMs = Math.max(previous.endMs, groupEndMs);
      continue;
    }

    activeSpans.push({ startMs: groupStartMs, endMs: groupEndMs });
  }

  return activeSpans;
}

export function buildTimeSegments({
  workflowTimespan,
  groupSpans,
  runs = [],
}: {
  workflowTimespan: Timespan;
  groupSpans: GroupSpan[];
  runs?: readonly RunTimes[];
}): TimeSegment[] {
  const timeSegments: TimeSegment[] = [];
  const handoverTimesMs = getRunHandoverTimesMs(runs, workflowTimespan);
  let handoverIndex = 0;

  const pushInactive = (
    startMs: number,
    endMs: number,
    endUnbounded = false,
  ) => {
    let pieceStartMs = startMs;
    while (
      handoverIndex < handoverTimesMs.length &&
      handoverTimesMs[handoverIndex] <= pieceStartMs
    ) {
      handoverIndex++;
    }
    while (
      handoverIndex < handoverTimesMs.length &&
      handoverTimesMs[handoverIndex] < endMs
    ) {
      const handoverMs = handoverTimesMs[handoverIndex];
      timeSegments.push({
        kind: 'inactive',
        timespan: new Timespan(pieceStartMs, handoverMs),
      });
      pieceStartMs = handoverMs;
      handoverIndex++;
    }
    timeSegments.push({
      kind: 'inactive',
      timespan: new Timespan(pieceStartMs, endMs, { endUnbounded }),
    });
  };

  let cursorMs = workflowTimespan.startTimeMs;
  for (const activeSpan of getActiveSpans(groupSpans, runs, workflowTimespan)) {
    if (cursorMs < activeSpan.startMs) {
      pushInactive(cursorMs, activeSpan.startMs);
    }
    timeSegments.push({
      kind: 'active',
      timespan: new Timespan(activeSpan.startMs, activeSpan.endMs),
    });
    cursorMs = activeSpan.endMs;
  }

  if (cursorMs < workflowTimespan.endTimeMs) {
    pushInactive(
      cursorMs,
      workflowTimespan.endTimeMs,
      workflowTimespan.endUnbounded,
    );
  }

  return timeSegments;
}
