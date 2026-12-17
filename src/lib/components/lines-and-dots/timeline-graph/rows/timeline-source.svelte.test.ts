import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { EventGroupKey } from '$lib/models/event-history/event-group-markers';
import {
  makeActivityGroup,
  makeTimerGroup,
  makeTimerStarted,
  makeWorkflowStarted,
  makeWorkflowTaskGroup,
} from '$lib/services/test-helpers/synthetic-events';
import type { HistoryEvent } from '$lib/types/events';

import { buildGroupSpans } from './group-spans';
import type { SelectedEventGroup } from './timeline-rows';
import type { TimelineRun, TimelineRunStatus } from './timeline-run';
import { buildTimeSegments } from '../scale/build-time-segments';
import { Timeline } from '../scale/timeline.svelte';

import {
  closedRunEvents,
  makeTestRun,
  openRunEvents,
} from './test-helpers/make-test-run.svelte';
import { TimelineSource } from './timeline-source.svelte';

vi.mock('./group-spans', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./group-spans')>();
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
    for (const [index, row] of nextClosedRows.toReversed().entries()) {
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
        getSource: () => source,
        getCurrentTimeMs: () => currentTimeMs,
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

const gapsOf = (source: TimelineSource) =>
  source.runSections.flatMap(({ runId, gap }) =>
    gap ? [{ runId, ...gap }] : [],
  );

describe('TimelineSource.runSections gaps', () => {
  it('has no gaps when every Run is loaded', () => {
    const { source } = makeSource([
      testRun('run-a', closedRunEvents()).run,
      testRun('run-b', openRunEvents()).run,
    ]);

    expect(gapsOf(source)).toEqual([]);
  });

  it('opens a Run’s gap between its ascending-cursor and descending-cursor rows', () => {
    const run = testRun('run-a', splitLoadEvents(), loading(100, 40));
    const { source, setReverseSort } = makeSource([run.run]);

    expect(source.rows.map((row) => row.group.id)).toEqual(['5', '100', '102']);
    expect(gapsOf(source)).toEqual([
      { runId: 'run-a', kind: 'loading', index: 1, rowCount: 17 },
    ]);

    setReverseSort(true);
    flushSync();
    expect(source.rows.map((row) => row.group.id)).toEqual(['102', '100', '5']);
    expect(gapsOf(source)).toEqual([
      { runId: 'run-a', kind: 'loading', index: 2, rowCount: 17 },
    ]);
  });

  it('puts the gap on the newer side of every loaded row with no descending page yet', () => {
    const run = testRun('run-a', closedRunEvents(), loading(0, 20));
    const { source, setReverseSort } = makeSource([run.run]);

    expect(gapsOf(source)).toEqual([
      { runId: 'run-a', kind: 'loading', index: 2, rowCount: 8 },
    ]);

    setReverseSort(true);
    flushSync();
    expect(source.rows.map((row) => row.group.id)).toEqual(['8', '5']);
    expect(gapsOf(source)).toEqual([
      { runId: 'run-a', kind: 'loading', index: 0, rowCount: 8 },
    ]);
  });

  it('opens the gap below pending rows, between the cursors', () => {
    const run = testRun('run-a', openRunEvents(), loading(6, 20));
    const { source, setReverseSort } = makeSource([run.run]);

    expect(source.rows.map((row) => row.group.id)).toEqual(['8', '5', '6']);
    expect(gapsOf(source)).toEqual([
      { runId: 'run-a', kind: 'loading', index: 2, rowCount: 7 },
    ]);

    setReverseSort(true);
    flushSync();
    expect(source.rows.map((row) => row.group.id)).toEqual(['8', '6', '5']);
    expect(gapsOf(source)).toEqual([
      { runId: 'run-a', kind: 'loading', index: 2, rowCount: 7 },
    ]);
  });

  it('places a loading Run with pending rows and an errored Run in both sorts', () => {
    const errored = testRun('run-a', splitLoadEvents(), {
      kind: 'partial',
      descMinId: 100,
      totalExpectedEvents: 40,
      error: new Error('boom'),
    });
    const open = testRun('run-b', openRunEvents(), loading(6, 20));
    const { source, setReverseSort } = makeSource([errored.run, open.run]);

    expect(source.rows.map((row) => row.id)).toEqual([
      'run-a:5',
      'run-a:100',
      'run-a:102',
      'run-b:8',
      'run-b:5',
      'run-b:6',
    ]);
    expect(gapsOf(source)).toEqual([
      { runId: 'run-a', kind: 'error', index: 1, rowCount: 1 },
      { runId: 'run-b', kind: 'loading', index: 5, rowCount: 7 },
    ]);

    setReverseSort(true);
    flushSync();
    expect(source.rows.map((row) => row.id)).toEqual([
      'run-b:8',
      'run-b:6',
      'run-b:5',
      'run-a:102',
      'run-a:100',
      'run-a:5',
    ]);
    expect(gapsOf(source)).toEqual([
      { runId: 'run-b', kind: 'loading', index: 2, rowCount: 7 },
      { runId: 'run-a', kind: 'error', index: 5, rowCount: 1 },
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

    expect(gapsOf(source)).toEqual([
      { runId: 'run-b', kind: 'loading', index: 3, rowCount: 17 },
      { runId: 'run-c', kind: 'loading', index: 7, rowCount: 8 },
    ]);

    setReverseSort(true);
    flushSync();
    expect(source.rows.map((row) => row.id)).toEqual([
      'run-c:8',
      'run-c:5',
      'run-b:102',
      'run-b:100',
      'run-b:5',
      'run-a:8',
      'run-a:5',
    ]);
    expect(gapsOf(source)).toEqual([
      { runId: 'run-c', kind: 'loading', index: 0, rowCount: 8 },
      { runId: 'run-b', kind: 'loading', index: 4, rowCount: 17 },
    ]);
  });

  it('gives three loading Runs three gaps', () => {
    const { source } = makeSource([
      testRun('run-a', closedRunEvents(), loading(0, 10)).run,
      testRun('run-b', splitLoadEvents(), loading(100, 40)).run,
      testRun('run-c', closedRunEvents(), loading(0, 20)).run,
    ]);

    expect(gapsOf(source)).toEqual([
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

    expect(gapsOf(source)).toEqual([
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

    expect(gapsOf(source)).toEqual([]);
  });

  it('assumes 50 rows for a loading Run with no rows and no estimate', () => {
    const empty = testRun('run-a', [], loading(0, 0));
    const { source } = makeSource([empty.run]);

    expect(gapsOf(source)).toEqual([
      { runId: 'run-a', kind: 'loading', index: 0, rowCount: 50 },
    ]);
  });

  it('closes a Run’s gap once it has loaded', () => {
    const run = testRun('run-a', closedRunEvents(), loading(0, 20));
    const { source } = makeSource([run.run]);

    run.setStatus({ kind: 'loaded' });
    flushSync();

    expect(gapsOf(source)).toEqual([]);
  });
});

const inEventGroup = (event: HistoryEvent, id: string): HistoryEvent =>
  ({ ...event, eventGroupMarkers: [{ label: { id } }] }) as HistoryEvent;

/** Activity 5, timer 8 and pending timer 11, all in event group A. */
const pendingEventGroupEvents = (): HistoryEvent[] => {
  const [activityScheduled, ...activityRest] = makeActivityGroup(5);
  const [timerStarted, timerFired] = makeTimerGroup(8);
  return [
    makeWorkflowStarted(1),
    ...makeWorkflowTaskGroup(2),
    inEventGroup(activityScheduled, 'A'),
    ...activityRest,
    inEventGroup(timerStarted, 'A'),
    timerFired,
    inEventGroup(makeTimerStarted(11), 'A'),
  ];
};

/** Activity 5 in `activityGroup` and timer 8 in `timerGroup`, when given. */
const groupedRunEvents = ({
  activityGroup,
  timerGroup,
}: {
  activityGroup?: string;
  timerGroup?: string;
}): HistoryEvent[] => {
  const [activityScheduled, ...activityRest] = makeActivityGroup(5);
  const [timerStarted, timerFired] = makeTimerGroup(8);
  return [
    makeWorkflowStarted(1),
    ...makeWorkflowTaskGroup(2),
    activityGroup
      ? inEventGroup(activityScheduled, activityGroup)
      : activityScheduled,
    ...activityRest,
    timerGroup ? inEventGroup(timerStarted, timerGroup) : timerStarted,
    timerFired,
  ];
};

function makeEventGroupSource(
  runs: TimelineRun[],
  {
    eventGroupKeys = [],
    eventGroupsVisible = false,
    reverseSort = false,
    failedOrPendingOnly = false,
  }: {
    eventGroupKeys?: EventGroupKey[];
    eventGroupsVisible?: boolean;
    reverseSort?: boolean;
    failedOrPendingOnly?: boolean;
  } = {},
) {
  let visible = $state(eventGroupsVisible);
  let selection = $state<SelectedEventGroup>();
  let source!: TimelineSource;
  cleanups.push(
    $effect.root(() => {
      source = new TimelineSource({
        getRuns: () => runs,
        getFilters: () => ({
          eventTypes: undefined,
          failedOrPendingOnly,
          eventGroupKeys,
        }),
        getReverseSort: () => reverseSort,
        getEventGroupsVisible: () => visible,
        getEventGroupSelection: () => selection,
      });
    }),
  );
  return {
    source,
    setEventGroupsVisible: (next: boolean) => {
      visible = next;
    },
    setEventGroupSelection: (next: SelectedEventGroup | undefined) => {
      selection = next;
    },
  };
}

describe('TimelineSource event groups', () => {
  const rangeOfThree = () => [
    testRun('a', groupedRunEvents({ activityGroup: 'A', timerGroup: 'B' })).run,
    testRun('b', groupedRunEvents({ activityGroup: 'A' })).run,
    testRun('c', groupedRunEvents({ timerGroup: 'C' })).run,
  ];

  it('gives each Run its own event-group rows, in its own section', () => {
    const { source } = makeEventGroupSource(rangeOfThree(), {
      eventGroupsVisible: true,
    });

    expect(source.rows.map((row) => row.id)).toEqual([
      'a:event-group:label:A',
      'a:event-group:label:B',
      'b:event-group:label:A',
      'c:event-group:label:C',
    ]);
  });

  it('selects each Run’s own group with an unqualified key', () => {
    const { source } = makeEventGroupSource(rangeOfThree(), {
      eventGroupKeys: ['label:A'],
    });

    expect(source.rows.map((row) => row.id)).toEqual(['a:5', 'b:5']);
  });

  it('selects each Run’s own event-group row with an unqualified key', () => {
    const { source } = makeEventGroupSource(rangeOfThree(), {
      eventGroupKeys: ['label:A'],
      eventGroupsVisible: true,
    });

    expect(source.rows.map((row) => row.id)).toEqual([
      'a:event-group:label:A',
      'b:event-group:label:A',
    ]);
  });

  it('shows every row when no Run in the range has the keys', () => {
    const { source } = makeEventGroupSource(rangeOfThree(), {
      eventGroupKeys: ['label:missing'],
    });

    expect(source.rows.map((row) => row.id)).toEqual([
      'a:5',
      'a:8',
      'b:5',
      'b:8',
      'c:5',
      'c:8',
    ]);
  });

  it('shows every row of a single Run without the keys', () => {
    const { source } = makeEventGroupSource(
      [testRun('a', groupedRunEvents({ activityGroup: 'A' })).run],
      { eventGroupKeys: ['label:missing'] },
    );

    expect(source.rows.map((row) => row.id)).toEqual(['a:5', 'a:8']);
  });

  it('opens a selected event group in its own Run’s section', () => {
    const { source, setEventGroupSelection } = makeEventGroupSource(
      rangeOfThree(),
      { eventGroupsVisible: true },
    );

    setEventGroupSelection({ runId: 'b', key: 'label:A' });
    flushSync();

    expect(source.selectedEventGroup?.key).toBe('label:A');
    expect(source.rows.map((row) => row.id)).toEqual([
      'a:event-group:label:A',
      'a:event-group:label:B',
      'b:event-group:label:A',
      'b:5',
      'c:event-group:label:C',
    ]);
  });

  it.each([
    { reverseSort: false, lifecycle: ['a:11', 'a:5', 'a:8'] },
    { reverseSort: true, lifecycle: ['a:11', 'a:8', 'a:5'] },
  ])(
    'keeps a pending event group in its Run’s section with its lifecycle rows below its header (reverseSort $reverseSort)',
    ({ reverseSort, lifecycle }) => {
      const latest = testRun('a', pendingEventGroupEvents());
      const older = testRun('b', groupedRunEvents({ activityGroup: 'B' }));
      const { source, setEventGroupSelection } = makeEventGroupSource(
        [older.run, latest.run],
        { eventGroupsVisible: true, reverseSort },
      );

      setEventGroupSelection({ runId: 'a', key: 'label:A' });
      flushSync();

      const latestSection = ['a:event-group:label:A', ...lifecycle];
      expect(source.rows.map((row) => row.id)).toEqual(
        reverseSort
          ? [...latestSection, 'b:event-group:label:B']
          : ['b:event-group:label:B', ...latestSection],
      );
    },
  );

  it.each([
    {
      reverseSort: false,
      failedOrPendingOnly: false,
      expected: ['a:event-group:label:A', 'a:11', 'a:5', 'a:8'],
    },
    {
      reverseSort: true,
      failedOrPendingOnly: false,
      expected: ['a:event-group:label:A', 'a:11', 'a:8', 'a:5'],
    },
    {
      reverseSort: false,
      failedOrPendingOnly: true,
      expected: ['a:event-group:label:A', 'a:11'],
    },
    {
      reverseSort: true,
      failedOrPendingOnly: true,
      expected: ['a:event-group:label:A', 'a:11'],
    },
  ])(
    'reports the selected event group’s header and last lifecycle row (reverseSort $reverseSort, failedOrPendingOnly $failedOrPendingOnly)',
    ({ reverseSort, failedOrPendingOnly, expected }) => {
      const latest = testRun('a', pendingEventGroupEvents());
      const older = testRun('b', groupedRunEvents({ activityGroup: 'A' }));
      const { source, setEventGroupSelection } = makeEventGroupSource(
        [older.run, latest.run],
        { eventGroupsVisible: true, reverseSort, failedOrPendingOnly },
      );

      setEventGroupSelection({ runId: 'a', key: 'label:A' });
      flushSync();

      const { headerIndex, bottomIndex } = source.selectedEventGroupRows!;
      expect(
        source.rows.slice(headerIndex, bottomIndex + 1).map((row) => row.id),
      ).toEqual(expected);
    },
  );

  it('reports a selected event group in a later Run’s section', () => {
    const { source, setEventGroupSelection } = makeEventGroupSource(
      rangeOfThree(),
      { eventGroupsVisible: true },
    );

    setEventGroupSelection({ runId: 'b', key: 'label:A' });
    flushSync();

    expect(source.selectedEventGroupRows).toEqual({
      headerIndex: 2,
      bottomIndex: 3,
    });
  });

  it('reports no selected event group rows without a selection', () => {
    const { source } = makeEventGroupSource(rangeOfThree(), {
      eventGroupsVisible: true,
    });

    expect(source.selectedEventGroupRows).toBeUndefined();
  });

  it('closes the open event group when the selection is cleared', () => {
    const { source, setEventGroupSelection } = makeEventGroupSource(
      rangeOfThree(),
      { eventGroupsVisible: true },
    );

    setEventGroupSelection({ runId: 'b', key: 'label:A' });
    flushSync();
    setEventGroupSelection(undefined);
    flushSync();

    expect(source.selectedEventGroup).toBeUndefined();
    expect(source.rows).toHaveLength(4);
  });

  it('has no selected event group when the selection is not in the rows', () => {
    const { source, setEventGroupSelection } = makeEventGroupSource(
      rangeOfThree(),
      { eventGroupsVisible: true },
    );

    setEventGroupSelection({ runId: 'c', key: 'label:A' });
    flushSync();

    expect(source.selectedEventGroup).toBeUndefined();
    expect(source.rows).toHaveLength(4);
  });

  it('has no selected event group while event groups are hidden', () => {
    const { source, setEventGroupSelection } =
      makeEventGroupSource(rangeOfThree());

    setEventGroupSelection({ runId: 'b', key: 'label:A' });
    flushSync();

    expect(source.selectedEventGroup).toBeUndefined();
  });

  it('lists each key once, labelled from the newest Run that has it', () => {
    const runs = rangeOfThree();
    const { source } = makeEventGroupSource(runs);

    expect(
      source.eventGroupOptions.map(({ group, eventCount }) => ({
        key: group.key,
        eventCount,
      })),
    ).toEqual([
      { key: 'label:A', eventCount: 2 },
      { key: 'label:B', eventCount: 1 },
      { key: 'label:C', eventCount: 1 },
    ]);
    const [optionA] = source.eventGroupOptions;
    expect(optionA.group).toBe(runs[1].eventGroupOptions[0].group);
  });

  it('keeps the option list while no Run’s options change', () => {
    const { source } = makeEventGroupSource(rangeOfThree());

    const options = source.eventGroupOptions;

    expect(source.eventGroupOptions).toBe(options);
  });

  it('hands a single Run’s options back as they are', () => {
    const { run } = testRun('a', groupedRunEvents({ activityGroup: 'A' }));
    const { source } = makeEventGroupSource([run]);

    expect(source.eventGroupOptions).toBe(run.eventGroupOptions);
  });

  it('has user-defined event groups when any Run in the range has them', () => {
    const plain = testRun('a', groupedRunEvents({})).run;
    const grouped = testRun('b', groupedRunEvents({ activityGroup: 'A' })).run;

    expect(makeEventGroupSource([plain]).source.hasUserDefinedEventGroups).toBe(
      false,
    );
    expect(
      makeEventGroupSource([plain, grouped]).source.hasUserDefinedEventGroups,
    ).toBe(true);
  });
});
