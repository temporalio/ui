import type { WorkflowEvent } from '$lib/types/events';
import { validTimeToDate } from '$lib/utilities/format-time';
import { isNullish } from '$lib/utilities/type-predicates';

/** Satisfied by both EventGroup and LazyGroup, so neither needs building. */
type GroupForSegments = {
  initialEvent: WorkflowEvent;
  lastEvent: WorkflowEvent;
  isPending: boolean;
};

/**
 * A group's times, parsed once. `lastEventMs` is null when the last event has
 * no time; such a group, like a pending one, runs until the workflow's end.
 */
export interface GroupSpan {
  startMs: number;
  lastEventMs: number | null;
  isPending: boolean;
}

/** Sorted by start time. Independent of the current time, so a clock tick can reuse it. */
export function buildGroupSpans(lazyGroups: GroupForSegments[]): GroupSpan[] {
  const groupSpans: GroupSpan[] = [];

  let isSorted = true;
  let previousStartMs = -Infinity;
  for (const group of lazyGroups) {
    const startTime = group.initialEvent.eventTime;

    if (isNullish(startTime)) {
      continue;
    }

    const startMs = validTimeToDate(startTime).getTime();
    const lastEventTime = group.lastEvent.eventTime;

    if (isSorted && startMs < previousStartMs) {
      isSorted = false;
    }

    groupSpans.push({
      startMs,
      lastEventMs: isNullish(lastEventTime)
        ? null
        : validTimeToDate(lastEventTime).getTime(),
      isPending: group.isPending,
    });

    previousStartMs = startMs;
  }

  if (!isSorted) {
    groupSpans.sort((a, b) => a.startMs - b.startMs);
  }

  return groupSpans;
}
