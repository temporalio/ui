import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  makeActivityGroup,
  makeTimerGroup,
  makeTimerStarted,
  makeWorkflowStarted,
  makeWorkflowTaskGroup,
} from '$lib/services/test-helpers/synthetic-events';
import type { HistoryEvent } from '$lib/types/events';

import { buildGroupSpans, buildTimeSegments } from './build-time-segments';
import type { TimelineRun, TimelineRunStatus } from './timeline-run';

import {
  closedRunEvents,
  makeTestRun,
  openRunEvents,
} from './test-helpers/make-test-run.svelte';
import { TimelineSource } from './timeline-source.svelte';
import { Timeline } from './timeline.svelte';

vi.mock('./build-time-segments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./build-time-segments')>();
  return { ...actual, buildGroupSpans: vi.fn(actual.buildGroupSpans) };
});

const buildGroupSpansSpy = vi.mocked(buildGroupSpans);

beforeEach(() => {
  buildGroupSpansSpy.mockClear();
});

const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) {
    cleanup();
  }
});

const testRun: typeof makeTestRun = (...args) => {
  const testRun = makeTestRun(...args);
  cleanups.push(testRun.dispose);
  return testRun;
};

function makeSource(runs: TimelineRun[]) {
  let reverseSort = $state(false);
  let source!: TimelineSource;
  cleanups.push(
    $effect.root(() => {
      source = new TimelineSource({
        getRuns: () => runs,
        getReverseSort: () => reverseSort,
      });
    }),
  );
  return {
    source,
    setReverseSort: (next: boolean) => {
      reverseSort = next;
    },
  };
}

describe('TimelineSource', () => {
  it('combines status, latest event time and first event time', () => {
    const closed = testRun('run-a', closedRunEvents());
    const open = testRun('run-b', openRunEvents(), {
      kind: 'loading',
      descMinId: 6,
      totalExpectedEvents: 0,
    });
    const { source } = makeSource([closed.run, open.run]);

    expect(source.loading).toBe(true);
    expect(source.loaded).toBe(false);
    expect(source.latestEventTimeMs).toBe(open.run.latestEventTimeMs);
    expect(source.firstEventTime).toBe(closed.run.firstEventTime);

    open.setStatus({ kind: 'loaded' });
    flushSync();
    expect(source.loading).toBe(false);
    expect(source.loaded).toBe(true);
  });

  it('resumes every Run', () => {
    const first = testRun('run-a', closedRunEvents());
    const second = testRun('run-b', openRunEvents());
    const { source } = makeSource([first.run, second.run]);

    source.resume();

    expect(first.resumeCount).toBe(1);
    expect(second.resumeCount).toBe(1);
  });

  it('routes runOf and materializeGroup to the Run that owns the row', () => {
    const first = testRun('run-a', closedRunEvents());
    const second = testRun('run-b', closedRunEvents());
    const { source } = makeSource([first.run, second.run]);

    const row = source.rows.find(({ id }) => id === 'run-b:5');
    expect(row).toBeDefined();
    if (!row) {
      return;
    }

    expect(source.runOf(row)).toBe(second.run);
    const materialized = source.materializeGroup(row);
    expect(materialized.id).toBe('5');
    expect(materialized).toBe(second.run.materializeGroup(row.group));
  });

  it('keeps a closed Run’s rows when the Latest Run takes a batch', async () => {
    const closed = testRun('run-a', closedRunEvents());
    const open = testRun('run-b', openRunEvents());
    const { source, setReverseSort } = makeSource([closed.run, open.run]);
    const closedRows = source.rows.filter(({ runId }) => runId === 'run-a');

    open.buffer.ingestHistoryEvent(makeTimerStarted(9));
    await Promise.resolve();
    flushSync();
    setReverseSort(true);
    flushSync();

    expect(source.rows.map(({ id }) => id)).toContain('run-b:9');
    const nextClosedRows = source.rows.filter(({ runId }) => runId === 'run-a');
    expect(nextClosedRows).toHaveLength(closedRows.length);
    for (const [index, row] of nextClosedRows.entries()) {
      expect(row).toBe(closedRows[index]);
    }
  });
});

const T0 = Date.UTC(2024, 0, 1);

const at = (offsetMs: number): string => new Date(T0 + offsetMs).toISOString();

const withEventTime = (event: HistoryEvent, offsetMs: number) =>
  ({ ...event, eventTime: at(offsetMs) }) as unknown as HistoryEvent;

const eventsFrom = (
  startOffsetMs: number,
  events: HistoryEvent[],
): HistoryEvent[] =>
  events.map((event, index) =>
    withEventTime(event, startOffsetMs + index * 1_000),
  );

function makeTimeline(source: TimelineSource, initialTimeMs: number) {
  let currentTimeMs = $state(initialTimeMs);
  let timeline!: Timeline;
  cleanups.push(
    $effect.root(() => {
      timeline = new Timeline({
        getFirstEventTime: () => source.firstEventTime,
        getOldestWorkflow: () => source.oldestRun.workflow,
        getNewestWorkflow: () => source.newestRun.workflow,
        getGroupSpans: () => source.groupSpans,
        getCurrentTimeMs: () => currentTimeMs,
        getLoading: () => source.loading,
      });
    }),
  );
  return {
    timeline,
    setCurrentTimeMs: (next: number) => {
      currentTimeMs = next;
    },
  };
}

describe('TimelineSource.groupSpans', () => {
  it('re-parses only the Latest Run when it takes a batch', async () => {
    const closed = testRun('run-a', eventsFrom(0, closedRunEvents()));
    const open = testRun('run-b', eventsFrom(60_000, openRunEvents()));
    const { source } = makeSource([closed.run, open.run]);

    const before = source.groupSpans;
    expect(buildGroupSpansSpy).toHaveBeenCalledTimes(2);
    const closedSpans = buildGroupSpansSpy.mock.results[0].value;

    open.buffer.ingestHistoryEvent(withEventTime(makeTimerStarted(9), 70_000));
    await Promise.resolve();
    flushSync();

    const after = source.groupSpans;
    expect(after).not.toBe(before);
    expect(after).toHaveLength(before.length + 1);
    expect(buildGroupSpansSpy).toHaveBeenCalledTimes(3);
    expect(buildGroupSpansSpy).toHaveBeenLastCalledWith(
      expect.arrayContaining([expect.objectContaining({ id: '9' })]),
    );
    for (const [index, span] of closedSpans.entries()) {
      expect(after[index]).toBe(span);
    }
  });

  it('keeps its identity and re-parses nothing on a clock tick', () => {
    const closed = testRun('run-a', eventsFrom(0, closedRunEvents()));
    const open = testRun('run-b', eventsFrom(60_000, openRunEvents()));
    const { source } = makeSource([closed.run, open.run]);
    const { timeline, setCurrentTimeMs } = makeTimeline(source, T0 + 100_000);

    const spans = source.groupSpans;
    const segments = timeline.segments;
    const callCount = buildGroupSpansSpy.mock.calls.length;

    setCurrentTimeMs(T0 + 200_000);
    flushSync();

    expect(timeline.segments).not.toEqual(segments);
    expect(source.groupSpans).toBe(spans);
    expect(buildGroupSpansSpy).toHaveBeenCalledTimes(callCount);
  });

  it('gives a three-Run range the segments of all its groups at once', () => {
    const runs = [0, 100_000, 200_000].map(
      (startOffsetMs, index) =>
        testRun(`run-${index}`, eventsFrom(startOffsetMs, closedRunEvents()))
          .run,
    );
    const { source } = makeSource(runs);
    const { timeline } = makeTimeline(source, T0 + 300_000);

    const expected = buildTimeSegments({
      workflowTimespan: timeline.workflowTimespan,
      groupSpans: buildGroupSpans(runs.flatMap((run) => run.lazyGroups)),
    });

    expect(timeline.segments).toEqual(expected);
    expect(
      timeline.segments.filter(({ kind }) => kind === 'inactive').length,
    ).toBeGreaterThanOrEqual(3);
  });
});

/**
 * A Run loaded from both ends: group 5 from the ascending cursor, timer groups
 * 100 and 102 from the descending cursor.
 */
const splitLoadEvents = (): HistoryEvent[] => [
  makeWorkflowStarted(1),
  ...makeWorkflowTaskGroup(2),
  ...makeActivityGroup(5),
  ...makeTimerGroup(100),
  ...makeTimerGroup(102),
];

const loading = (
  descMinId: number,
  totalExpectedEvents: number,
): TimelineRunStatus => ({ kind: 'loading', descMinId, totalExpectedEvents });

describe('TimelineSource.loadingGaps', () => {
  it('has no gaps when every Run is loaded', () => {
    const { source } = makeSource([
      testRun('run-a', closedRunEvents()).run,
      testRun('run-b', openRunEvents()).run,
    ]);

    expect(source.loadingGaps).toEqual([]);
  });

  it('opens a Run’s gap where its descending-cursor rows start', () => {
    const run = testRun('run-a', splitLoadEvents(), loading(100, 40));
    const { source, setReverseSort } = makeSource([run.run]);

    expect(source.rows.map((row) => row.group.id)).toEqual(['5', '100', '102']);
    expect(source.loadingGaps).toEqual([
      { runId: 'run-a', kind: 'loading', index: 1, rowCount: 17 },
    ]);

    setReverseSort(true);
    flushSync();
    expect(source.loadingGaps).toEqual([
      { runId: 'run-a', kind: 'loading', index: 1, rowCount: 17 },
    ]);
  });

  it('puts the gap below every loaded row with no descending page yet', () => {
    const run = testRun('run-a', closedRunEvents(), loading(0, 20));
    const { source, setReverseSort } = makeSource([run.run]);

    expect(source.loadingGaps).toEqual([
      { runId: 'run-a', kind: 'loading', index: 2, rowCount: 8 },
    ]);

    setReverseSort(true);
    flushSync();
    expect(source.loadingGaps).toEqual([
      { runId: 'run-a', kind: 'loading', index: 0, rowCount: 8 },
    ]);
  });

  it('opens the gap below pending rows, between the cursors', () => {
    const run = testRun('run-a', openRunEvents(), loading(6, 20));
    const { source } = makeSource([run.run]);

    expect(source.rows.map((row) => row.group.id)).toEqual(['8', '5', '6']);
    expect(source.loadingGaps).toEqual([
      { runId: 'run-a', kind: 'loading', index: 2, rowCount: 7 },
    ]);
  });

  it('gives each loading Run in a range its own gap', () => {
    const closed = testRun('run-a', closedRunEvents());
    const split = testRun('run-b', splitLoadEvents(), loading(100, 40));
    const ascendingOnly = testRun('run-c', closedRunEvents(), loading(0, 20));
    const { source, setReverseSort } = makeSource([
      closed.run,
      split.run,
      ascendingOnly.run,
    ]);

    expect(source.loadingGaps).toEqual([
      { runId: 'run-b', kind: 'loading', index: 3, rowCount: 17 },
      { runId: 'run-c', kind: 'loading', index: 7, rowCount: 8 },
    ]);

    setReverseSort(true);
    flushSync();
    expect(source.loadingGaps).toEqual([
      { runId: 'run-b', kind: 'loading', index: 3, rowCount: 17 },
      { runId: 'run-c', kind: 'loading', index: 5, rowCount: 8 },
    ]);
  });

  it('gives three loading Runs three gaps', () => {
    const { source } = makeSource([
      testRun('run-a', closedRunEvents(), loading(0, 10)).run,
      testRun('run-b', splitLoadEvents(), loading(100, 40)).run,
      testRun('run-c', closedRunEvents(), loading(0, 20)).run,
    ]);

    expect(source.loadingGaps).toEqual([
      { runId: 'run-a', kind: 'loading', index: 2, rowCount: 3 },
      { runId: 'run-b', kind: 'loading', index: 3, rowCount: 17 },
      { runId: 'run-c', kind: 'loading', index: 7, rowCount: 8 },
    ]);
  });

  it('shows an errored Run as one error row where its gap would be', () => {
    const errored = testRun('run-a', splitLoadEvents(), {
      kind: 'partial',
      descMinId: 100,
      totalExpectedEvents: 40,
      error: new Error('boom'),
    });
    const { source } = makeSource([errored.run]);

    expect(source.loadingGaps).toEqual([
      { runId: 'run-a', kind: 'error', index: 1, rowCount: 1 },
    ]);
  });

  it('has no gap for a Run that stopped without an error', () => {
    const stopped = testRun('run-a', closedRunEvents(), {
      kind: 'partial',
      descMinId: 0,
      totalExpectedEvents: 20,
    });
    const { source } = makeSource([stopped.run]);

    expect(source.loadingGaps).toEqual([]);
  });

  it('assumes 50 rows for a loading Run with no rows and no estimate', () => {
    const empty = testRun('run-a', [], loading(0, 0));
    const { source } = makeSource([empty.run]);

    expect(source.loadingGaps).toEqual([
      { runId: 'run-a', kind: 'loading', index: 0, rowCount: 50 },
    ]);
  });

  it('closes a Run’s gap once it has loaded', () => {
    const run = testRun('run-a', closedRunEvents(), loading(0, 20));
    const { source } = makeSource([run.run]);

    run.setStatus({ kind: 'loaded' });
    flushSync();

    expect(source.loadingGaps).toEqual([]);
  });
});
