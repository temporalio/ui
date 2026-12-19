import { onTestFinished } from 'vitest';

import type { LazyGroup } from '$lib/services/grouped-event-buffer';
import type { WorkflowExecution } from '$lib/types/workflows';

import { buildGroupSpans } from '../../source/group-spans';
import type { TimelineRun } from '../../source/timeline-run';
import { iso, T0 } from '../../test-helpers/time';
import { Timeline } from '../timeline.svelte';

export const groupBetween = (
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

export type FakeRun = {
  workflow?: Partial<WorkflowExecution>;
  firstEventOffsetMs?: number;
};

const fakeRun = ({ workflow, firstEventOffsetMs }: FakeRun): TimelineRun =>
  ({
    workflow: {
      executionTime: iso(0),
      startTime: iso(0),
      endTime: iso(100_000),
      ...workflow,
    },
    history: {
      events:
        firstEventOffsetMs === undefined
          ? []
          : [{ eventTime: iso(firstEventOffsetMs) }],
    },
  }) as unknown as TimelineRun;

/**
 * A Timeline over a stand-in for TimelineSource, disposed after the test. Each
 * Run defaults to 0–100 s.
 */
export function makeTimeline({
  runs = [{}],
  getGroups = () => [],
  loading = false,
  getCurrentTimeMs = () => T0 + 100_000,
  shouldCollapseByDefault = false,
}: {
  runs?: FakeRun[];
  getGroups?: () => LazyGroup[];
  loading?: boolean;
  getCurrentTimeMs?: () => number;
  shouldCollapseByDefault?: boolean;
} = {}): Timeline {
  const timelineRuns = runs.map(fakeRun);
  let timeline!: Timeline;
  onTestFinished(
    $effect.root(() => {
      timeline = new Timeline({
        getSource: () => ({
          runs: timelineRuns,
          oldestRun: timelineRuns[0],
          newestRun: timelineRuns[timelineRuns.length - 1],
          groupSpans: buildGroupSpans(getGroups()),
          loading,
        }),
        getCurrentTimeMs,
        getShouldCollapseByDefault: () => shouldCollapseByDefault,
      });
    }),
  );
  return timeline;
}
