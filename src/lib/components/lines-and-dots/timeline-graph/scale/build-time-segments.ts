import { Timespan } from './timespan';
import type { TimeSegment } from './types';
import type { GroupSpan } from '../rows/group-spans';

function getGroupEndMs(groupSpan: GroupSpan, workflowEndMs: number): number {
  if (groupSpan.lastEventMs === null) {
    return workflowEndMs;
  }

  if (groupSpan.isPending) {
    return Math.max(workflowEndMs, groupSpan.lastEventMs);
  }

  return groupSpan.lastEventMs;
}

export function buildTimeSegments({
  workflowTimespan,
  groupSpans,
}: {
  workflowTimespan: Timespan;
  groupSpans: GroupSpan[];
}): TimeSegment[] {
  const timeSegments: TimeSegment[] = [];
  const workflowStartMs = workflowTimespan.startTimeMs;
  const workflowEndMs = workflowTimespan.endTimeMs;

  let cursorMs = workflowStartMs;
  let activeStartMs: number | null = null;

  for (const groupSpan of groupSpans) {
    const groupStartMs = Math.min(
      Math.max(groupSpan.startMs, workflowStartMs),
      workflowEndMs,
    );
    const groupEndMs = Math.min(
      Math.max(getGroupEndMs(groupSpan, workflowEndMs), workflowStartMs),
      workflowEndMs,
    );

    if (groupEndMs <= groupStartMs) {
      continue;
    }

    if (activeStartMs !== null && groupStartMs <= cursorMs) {
      cursorMs = Math.max(cursorMs, groupEndMs);
      continue;
    }

    if (activeStartMs !== null) {
      timeSegments.push({
        kind: 'active',
        timespan: new Timespan(activeStartMs, cursorMs),
      });
    }

    if (cursorMs < groupStartMs) {
      timeSegments.push({
        kind: 'inactive',
        timespan: new Timespan(cursorMs, groupStartMs),
      });
    }

    activeStartMs = groupStartMs;
    cursorMs = groupEndMs;
  }

  if (activeStartMs !== null) {
    timeSegments.push({
      kind: 'active',
      timespan: new Timespan(activeStartMs, cursorMs),
    });
  }

  if (cursorMs < workflowEndMs) {
    timeSegments.push({
      kind: 'inactive',
      timespan: new Timespan(cursorMs, workflowEndMs, {
        endUnbounded: workflowTimespan.endUnbounded,
      }),
    });
  }

  return timeSegments;
}
