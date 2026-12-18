import { flushSync } from 'svelte';
import { describe, expect, it } from 'vitest';

import {
  makeTimerGroup,
  makeTimerStarted,
  makeWorkflowStarted,
  makeWorkflowTaskFailed,
  makeWorkflowTaskGroup,
  makeWorkflowTaskScheduled,
  makeWorkflowTaskStarted,
} from '$lib/services/test-helpers/synthetic-events';
import type { HistoryEvent } from '$lib/types/events';

import type { RowFilters } from './timeline-rows';
import type { TimelineRun, TimelineRunStatus } from './timeline-run';
import { T0 } from '../test-helpers/time';

import {
  closedRunEvents,
  eventsFrom,
  gapsOf,
  groupedRunEvents,
  loading,
  makeSource,
  makeTestRun,
  openRunEvents,
  pendingEventGroupEvents,
  rowIds,
  splitLoadEvents,
  withEventTime,
} from './test-helpers/make-test-run.svelte';

const failedLoad = (
  descMinId: number,
  totalExpectedEvents: number,
): TimelineRunStatus => ({
  kind: 'partial',
  descMinId,
  totalExpectedEvents,
  error: new Error('boom'),
});

describe('TimelineSource', () => {
  it('is loading until every Run has loaded', () => {
    const closed = makeTestRun('a', closedRunEvents());
    const open = makeTestRun('b', closedRunEvents(), loading(0, 20));
    const { source } = makeSource([closed.run, open.run]);

    expect(source.loading).toBe(true);
    expect(source.loaded).toBe(false);
    expect(gapsOf(source)).toMatchObject([{ runId: 'b', kind: 'loading' }]);

    open.setStatus({ kind: 'partial', descMinId: 0, totalExpectedEvents: 20 });
    flushSync();
    expect(source.loading).toBe(false);
    expect(source.loaded).toBe(false);

    open.setStatus({ kind: 'loaded' });
    flushSync();
    expect(source.loading).toBe(false);
    expect(source.loaded).toBe(true);
    expect(gapsOf(source)).toEqual([]);
  });

  it('routes runOf and materializeGroup to the Run that owns the row', () => {
    const first = makeTestRun('a', closedRunEvents());
    const second = makeTestRun('b', closedRunEvents());
    const { source } = makeSource([first.run, second.run]);

    const row = source.rows.find(({ id }) => id === 'b:5');
    if (!row) {
      throw new Error('No row b:5');
    }

    expect(source.runOf(row)).toBe(second.run);
    const materialized = source.materializeGroup(row);
    expect(materialized?.id).toBe('5');
    expect(materialized).toBe(second.run.history.materializeGroup(row.group));
  });

  it('keeps every existing row when the Latest Run takes a batch', async () => {
    const closed = makeTestRun('a', closedRunEvents());
    const open = makeTestRun('b', openRunEvents());
    const { source } = makeSource([closed.run, open.run]);
    const rowsBefore = new Map(source.rows.map((row) => [row.id, row]));

    open.buffer.ingestHistoryEvent(makeTimerStarted(9));
    await Promise.resolve();
    flushSync();

    expect(rowIds(source)).toEqual(['a:5', 'a:8', 'b:8', 'b:9', 'b:5', 'b:6']);
    for (const row of source.rows) {
      if (row.id !== 'b:9') {
        expect(row).toBe(rowsBefore.get(row.id));
      }
    }
  });

  /** Timer 5 is pending, timer 6 closed and timer 8 pending. */
  const twoPendingTimers = (): HistoryEvent[] => [
    makeWorkflowStarted(1),
    ...makeWorkflowTaskGroup(2),
    makeTimerStarted(5),
    ...makeTimerGroup(6),
    makeTimerStarted(8),
  ];

  it.each<[string, TimelineRunStatus, string[], string[]]>([
    [
      'loaded',
      { kind: 'loaded' },
      ['a:5', 'a:8', 'a:6'],
      ['a:8', 'a:5', 'a:6'],
    ],
    [
      'no descending page yet',
      loading(0, 0),
      ['a:5', 'a:6', 'a:8'],
      ['a:8', 'a:6', 'a:5'],
    ],
    [
      'descending cursor reached both',
      loading(5, 0),
      ['a:5', 'a:8', 'a:6'],
      ['a:8', 'a:5', 'a:6'],
    ],
    [
      'descending cursor stopped exactly at the newer one',
      loading(8, 0),
      ['a:8', 'a:5', 'a:6'],
      ['a:8', 'a:6', 'a:5'],
    ],
    [
      'descending cursor stopped above both',
      loading(9, 0),
      ['a:5', 'a:6', 'a:8'],
      ['a:8', 'a:6', 'a:5'],
    ],
  ])(
    'lifts pending rows to the top of their Run’s section (%s)',
    (_, status, ascending, descending) => {
      const { run } = makeTestRun('a', twoPendingTimers(), status);
      const { source, setReverseSort } = makeSource([run]);

      expect(rowIds(source)).toEqual(ascending);

      setReverseSort(true);
      flushSync();
      expect(rowIds(source)).toEqual(descending);
    },
  );

  it('failedOrPendingOnly hides rows but groupSpans still cover every group', () => {
    const { run } = makeTestRun('a', eventsFrom(0, openRunEvents()));
    const { source } = makeSource([run], {
      filters: { failedOrPendingOnly: true },
    });

    expect(rowIds(source)).toEqual(['a:8']);
    expect(source.groupSpans.map(({ startMs }) => startMs - T0)).toEqual([
      4_000, 5_000, 7_000,
    ]);
  });

  it('hides other categories from both rows and groupSpans', () => {
    const { run } = makeTestRun('a', eventsFrom(0, closedRunEvents()));
    const { source } = makeSource([run], {
      filters: { eventTypes: ['timer'] },
    });

    expect(rowIds(source)).toEqual(['a:8']);
    expect(source.groupSpans.map(({ startMs }) => startMs - T0)).toEqual([
      7_000,
    ]);
  });

  it('reports a workflow task failure only from a loaded Run', () => {
    const failedTaskEvents = [
      makeWorkflowStarted(1),
      makeWorkflowTaskScheduled(2),
      makeWorkflowTaskStarted(3, 2),
      makeWorkflowTaskFailed(4, 2),
    ];
    const failing = makeTestRun('a', failedTaskEvents, loading(0, 4));
    const { source } = makeSource([failing.run]);

    expect(source.hasWorkflowTaskFailedError).toBe(false);

    failing.setStatus({ kind: 'loaded' });
    flushSync();
    expect(source.hasWorkflowTaskFailedError).toBe(true);
  });

  it('keeps a closed Run’s spans when the newest Run takes a batch', async () => {
    const closed = makeTestRun('a', eventsFrom(0, closedRunEvents()));
    const open = makeTestRun('b', eventsFrom(60_000, openRunEvents()));
    const { source } = makeSource([closed.run, open.run]);
    const [firstClosedSpan, secondClosedSpan] = source.groupSpans;

    open.buffer.ingestHistoryEvent(withEventTime(makeTimerStarted(9), 70_000));
    await Promise.resolve();
    flushSync();

    expect(source.groupSpans.map(({ startMs }) => startMs - T0)).toEqual([
      4_000, 7_000, 64_000, 65_000, 67_000, 70_000,
    ]);
    expect(source.groupSpans[0]).toBe(firstClosedSpan);
    expect(source.groupSpans[1]).toBe(secondClosedSpan);
  });

  it('keeps its options and spans when the runs array changes but its Runs do not', () => {
    const runs = [
      makeTestRun('a', groupedRunEvents({ activityGroup: 'A' })).run,
      makeTestRun('b', groupedRunEvents({ timerGroup: 'B' })).run,
    ];
    const { source, setRuns } = makeSource(runs);
    const { eventGroupOptions, groupSpans } = source;

    setRuns([...runs]);
    flushSync();

    expect(source.eventGroupOptions).toBe(eventGroupOptions);
    expect(source.groupSpans).toBe(groupSpans);
  });
});

describe('TimelineSource.runSections', () => {
  type SectionCase = {
    name: string;
    runs: () => TimelineRun[];
    filters?: Partial<RowFilters>;
    ascending: { runId: string; firstRowIndex: number }[];
    descending: { runId: string; firstRowIndex: number }[];
  };

  it.each<SectionCase>([
    {
      name: 'every Run has rows',
      runs: () => [
        makeTestRun('a', closedRunEvents()).run,
        makeTestRun('b', openRunEvents()).run,
      ],
      ascending: [
        { runId: 'a', firstRowIndex: 0 },
        { runId: 'b', firstRowIndex: 2 },
      ],
      descending: [
        { runId: 'b', firstRowIndex: 0 },
        { runId: 'a', firstRowIndex: 3 },
      ],
    },
    {
      name: 'a Run’s rows are all filtered out',
      runs: () => [
        makeTestRun('a', closedRunEvents()).run,
        makeTestRun('b', openRunEvents()).run,
      ],
      filters: { failedOrPendingOnly: true },
      ascending: [{ runId: 'b', firstRowIndex: 0 }],
      descending: [{ runId: 'b', firstRowIndex: 0 }],
    },
    {
      name: 'a Run with no rows is still loading',
      runs: () => [
        makeTestRun('a', closedRunEvents(), loading(0, 20)).run,
        makeTestRun('b', openRunEvents()).run,
      ],
      filters: { failedOrPendingOnly: true },
      ascending: [
        { runId: 'a', firstRowIndex: 0 },
        { runId: 'b', firstRowIndex: 0 },
      ],
      descending: [
        { runId: 'b', firstRowIndex: 0 },
        { runId: 'a', firstRowIndex: 1 },
      ],
    },
    {
      name: 'a Run has no groups yet, waiting out its first workflow task backoff',
      runs: () => [
        makeTestRun('a', closedRunEvents()).run,
        makeTestRun('b', [makeWorkflowStarted(1)]).run,
      ],
      ascending: [
        { runId: 'a', firstRowIndex: 0 },
        { runId: 'b', firstRowIndex: 2 },
      ],
      descending: [
        { runId: 'b', firstRowIndex: 0 },
        { runId: 'a', firstRowIndex: 0 },
      ],
    },
    {
      name: 'a Run with no groups and a Run whose rows are all filtered out',
      runs: () => [
        makeTestRun('a', closedRunEvents()).run,
        makeTestRun('b', [makeWorkflowStarted(1)]).run,
        makeTestRun('c', openRunEvents()).run,
      ],
      filters: { failedOrPendingOnly: true },
      ascending: [
        { runId: 'b', firstRowIndex: 0 },
        { runId: 'c', firstRowIndex: 0 },
      ],
      descending: [
        { runId: 'c', firstRowIndex: 0 },
        { runId: 'b', firstRowIndex: 1 },
      ],
    },
    {
      name: 'no Run has rows',
      runs: () => [
        makeTestRun('a', closedRunEvents()).run,
        makeTestRun('b', closedRunEvents()).run,
      ],
      filters: { failedOrPendingOnly: true },
      ascending: [
        { runId: 'a', firstRowIndex: 0 },
        { runId: 'b', firstRowIndex: 0 },
      ],
      descending: [
        { runId: 'b', firstRowIndex: 0 },
        { runId: 'a', firstRowIndex: 0 },
      ],
    },
  ])(
    'starts each shown Run’s section at its first row ($name)',
    ({ runs, filters, ascending, descending }) => {
      const { source, setReverseSort } = makeSource(runs(), { filters });
      const sections = () =>
        source.runSections.map(({ runId, firstRowIndex }) => ({
          runId,
          firstRowIndex,
        }));

      expect(sections()).toEqual(ascending);

      setReverseSort(true);
      flushSync();
      expect(sections()).toEqual(descending);
    },
  );

  it('counts an open event group’s lifecycle rows before the next Run’s section', () => {
    const { source, setReverseSort } = makeSource(
      [
        makeTestRun('a', pendingEventGroupEvents()).run,
        makeTestRun('b', groupedRunEvents({ activityGroup: 'B' })).run,
      ],
      { eventGroupsVisible: true, selection: { runId: 'a', key: 'label:A' } },
    );

    expect(source.runSections).toEqual([
      { runId: 'a', firstRowIndex: 0 },
      { runId: 'b', firstRowIndex: 4 },
    ]);

    setReverseSort(true);
    flushSync();
    expect(source.runSections).toEqual([
      { runId: 'b', firstRowIndex: 0 },
      { runId: 'a', firstRowIndex: 1 },
    ]);
  });
});

describe('TimelineSource loading gaps', () => {
  type GapCase = {
    name: string;
    runs: () => TimelineRun[];
    reverseSort: boolean;
    rows: string[];
    gaps: { runId: string; kind: string; index: number }[];
  };

  it.each<GapCase>([
    {
      name: 'between the cursors',
      runs: () => [makeTestRun('a', splitLoadEvents(), loading(100, 40)).run],
      reverseSort: false,
      rows: ['a:5', 'a:100', 'a:102'],
      gaps: [{ runId: 'a', kind: 'loading', index: 1 }],
    },
    {
      name: 'between the cursors, descending',
      runs: () => [makeTestRun('a', splitLoadEvents(), loading(100, 40)).run],
      reverseSort: true,
      rows: ['a:102', 'a:100', 'a:5'],
      gaps: [{ runId: 'a', kind: 'loading', index: 2 }],
    },
    {
      name: 'after every row with no descending page yet',
      runs: () => [makeTestRun('a', closedRunEvents(), loading(0, 20)).run],
      reverseSort: false,
      rows: ['a:5', 'a:8'],
      gaps: [{ runId: 'a', kind: 'loading', index: 2 }],
    },
    {
      name: 'above every row with no descending page yet, descending',
      runs: () => [makeTestRun('a', closedRunEvents(), loading(0, 20)).run],
      reverseSort: true,
      rows: ['a:8', 'a:5'],
      gaps: [{ runId: 'a', kind: 'loading', index: 0 }],
    },
    {
      name: 'below pending rows',
      runs: () => [makeTestRun('a', openRunEvents(), loading(6, 20)).run],
      reverseSort: false,
      rows: ['a:8', 'a:5', 'a:6'],
      gaps: [{ runId: 'a', kind: 'loading', index: 2 }],
    },
    {
      name: 'below pending rows, descending',
      runs: () => [makeTestRun('a', openRunEvents(), loading(6, 20)).run],
      reverseSort: true,
      rows: ['a:8', 'a:6', 'a:5'],
      gaps: [{ runId: 'a', kind: 'loading', index: 2 }],
    },
    {
      name: 'an error row where the gap would be',
      runs: () => [
        makeTestRun('a', splitLoadEvents(), failedLoad(100, 40)).run,
      ],
      reverseSort: false,
      rows: ['a:5', 'a:100', 'a:102'],
      gaps: [{ runId: 'a', kind: 'error', index: 1 }],
    },
    {
      name: 'one per loading Run in a range',
      runs: () => [
        makeTestRun('a', closedRunEvents()).run,
        makeTestRun('b', splitLoadEvents(), loading(100, 40)).run,
        makeTestRun('c', closedRunEvents(), loading(0, 20)).run,
      ],
      reverseSort: false,
      rows: ['a:5', 'a:8', 'b:5', 'b:100', 'b:102', 'c:5', 'c:8'],
      gaps: [
        { runId: 'b', kind: 'loading', index: 3 },
        { runId: 'c', kind: 'loading', index: 7 },
      ],
    },
    {
      name: 'one per loading Run in a range, descending',
      runs: () => [
        makeTestRun('a', closedRunEvents()).run,
        makeTestRun('b', splitLoadEvents(), loading(100, 40)).run,
        makeTestRun('c', closedRunEvents(), loading(0, 20)).run,
      ],
      reverseSort: true,
      rows: ['c:8', 'c:5', 'b:102', 'b:100', 'b:5', 'a:8', 'a:5'],
      gaps: [
        { runId: 'c', kind: 'loading', index: 0 },
        { runId: 'b', kind: 'loading', index: 4 },
      ],
    },
  ])('places the gap $name', ({ runs, reverseSort, rows, gaps }) => {
    const { source } = makeSource(runs(), { reverseSort });

    expect(rowIds(source)).toEqual(rows);
    expect(gapsOf(source)).toMatchObject(gaps);
    expect(gapsOf(source)).toHaveLength(gaps.length);
  });

  type RowCountCase = {
    name: string;
    events: () => HistoryEvent[];
    status: TimelineRunStatus;
    filters?: Partial<RowFilters>;
    gap: { kind: string; rowCount: number } | undefined;
  };

  it.each<RowCountCase>([
    {
      name: 'half the expected events, less the rows shown',
      events: splitLoadEvents,
      status: loading(100, 40),
      gap: { kind: 'loading', rowCount: 17 },
    },
    {
      name: 'less only the rows a filter shows',
      events: closedRunEvents,
      status: loading(0, 20),
      filters: { failedOrPendingOnly: true },
      gap: { kind: 'loading', rowCount: 10 },
    },
    {
      name: '50 rows with no rows and no expected events',
      events: () => [],
      status: loading(0, 0),
      gap: { kind: 'loading', rowCount: 50 },
    },
    {
      name: 'no gap with rows but no expected events',
      events: closedRunEvents,
      status: loading(0, 0),
      gap: undefined,
    },
    {
      name: 'no gap once the rows outnumber the estimate',
      events: closedRunEvents,
      status: loading(0, 2),
      gap: undefined,
    },
    {
      name: 'one row for an error',
      events: splitLoadEvents,
      status: failedLoad(100, 40),
      gap: { kind: 'error', rowCount: 1 },
    },
    {
      name: 'no gap for a Run that stopped without an error',
      events: closedRunEvents,
      status: { kind: 'partial', descMinId: 0, totalExpectedEvents: 20 },
      gap: undefined,
    },
  ])(
    'estimates a loading gap’s row count: $name',
    ({ events, status, filters, gap }) => {
      const { run } = makeTestRun('a', events(), status);
      const { source } = makeSource([run], { filters });

      const [section] = source.runSections;
      expect(
        section.gap && {
          kind: section.gap.kind,
          rowCount: section.gap.rowCount,
        },
      ).toEqual(gap);
    },
  );

  it('hides loading gaps while event groups show', () => {
    const { run } = makeTestRun('a', pendingEventGroupEvents(), loading(0, 40));
    const { source, setEventGroupsVisible } = makeSource([run]);

    expect(gapsOf(source)).toHaveLength(1);

    setEventGroupsVisible(true);
    flushSync();
    expect(gapsOf(source)).toEqual([]);
  });
});

describe('TimelineSource event groups', () => {
  const rangeOfThree = () => [
    makeTestRun('a', groupedRunEvents({ activityGroup: 'A', timerGroup: 'B' }))
      .run,
    makeTestRun('b', groupedRunEvents({ activityGroup: 'A' })).run,
    makeTestRun('c', groupedRunEvents({ timerGroup: 'C' })).run,
  ];

  it('gives each Run its own event-group rows, in its own section', () => {
    const { source } = makeSource(rangeOfThree(), {
      eventGroupsVisible: true,
    });

    expect(rowIds(source)).toEqual([
      'a:event-group:label:A',
      'a:event-group:label:B',
      'b:event-group:label:A',
      'c:event-group:label:C',
    ]);
  });

  it.each([
    { eventGroupsVisible: false, rows: ['a:5', 'b:5'] },
    {
      eventGroupsVisible: true,
      rows: ['a:event-group:label:A', 'b:event-group:label:A'],
    },
  ])(
    'selects each Run’s own rows with an unqualified key (eventGroupsVisible $eventGroupsVisible)',
    ({ eventGroupsVisible, rows }) => {
      const { source } = makeSource(rangeOfThree(), {
        filters: { eventGroupKeys: ['label:A'] },
        eventGroupsVisible,
      });

      expect(rowIds(source)).toEqual(rows);
    },
  );

  it('shows every row when no Run in the range has the keys', () => {
    const { source } = makeSource(rangeOfThree(), {
      filters: { eventGroupKeys: ['label:missing'] },
    });

    expect(rowIds(source)).toEqual(['a:5', 'a:8', 'b:5', 'b:8', 'c:5', 'c:8']);
  });

  it('shows group rows when event groups are visible but no Run has any', () => {
    const { source } = makeSource(
      [makeTestRun('a', groupedRunEvents({})).run],
      { eventGroupsVisible: true },
    );

    expect(source.showEventGroups).toBe(false);
    expect(rowIds(source)).toEqual(['a:5', 'a:8']);
  });

  it('opens a selected event group in its own Run’s section', () => {
    const { source, setSelection } = makeSource(rangeOfThree(), {
      eventGroupsVisible: true,
    });

    setSelection({ runId: 'b', key: 'label:A' });
    flushSync();

    expect(source.selectedEventGroup?.key).toBe('label:A');
    expect(rowIds(source)).toEqual([
      'a:event-group:label:A',
      'a:event-group:label:B',
      'b:event-group:label:A',
      'b:5',
      'c:event-group:label:C',
    ]);
  });

  it.each([
    {
      reverseSort: false,
      failedOrPendingOnly: false,
      rows: [
        'b:event-group:label:B',
        'a:event-group:label:A',
        'a:11',
        'a:5',
        'a:8',
      ],
      openGroup: ['a:event-group:label:A', 'a:11', 'a:5', 'a:8'],
    },
    {
      reverseSort: true,
      failedOrPendingOnly: false,
      rows: [
        'a:event-group:label:A',
        'a:11',
        'a:8',
        'a:5',
        'b:event-group:label:B',
      ],
      openGroup: ['a:event-group:label:A', 'a:11', 'a:8', 'a:5'],
    },
    {
      reverseSort: false,
      failedOrPendingOnly: true,
      rows: ['a:event-group:label:A', 'a:11'],
      openGroup: ['a:event-group:label:A', 'a:11'],
    },
    {
      reverseSort: true,
      failedOrPendingOnly: true,
      rows: ['a:event-group:label:A', 'a:11'],
      openGroup: ['a:event-group:label:A', 'a:11'],
    },
  ])(
    'opens a pending event group with its pending lifecycle rows first (reverseSort $reverseSort, failedOrPendingOnly $failedOrPendingOnly)',
    ({ reverseSort, failedOrPendingOnly, rows, openGroup }) => {
      const { source } = makeSource(
        [
          makeTestRun('b', groupedRunEvents({ activityGroup: 'B' })).run,
          makeTestRun('a', pendingEventGroupEvents()).run,
        ],
        {
          reverseSort,
          filters: { failedOrPendingOnly },
          eventGroupsVisible: true,
          selection: { runId: 'a', key: 'label:A' },
        },
      );

      expect(rowIds(source)).toEqual(rows);
      const { headerIndex, bottomIndex } = source.selectedEventGroupRows!;
      expect(
        source.rows.slice(headerIndex, bottomIndex + 1).map((row) => row.id),
      ).toEqual(openGroup);
    },
  );

  it('closes the open event group when the selection is cleared', () => {
    const { source, setSelection } = makeSource(rangeOfThree(), {
      eventGroupsVisible: true,
    });
    expect(source.selectedEventGroupRows).toBeUndefined();

    setSelection({ runId: 'b', key: 'label:A' });
    flushSync();
    expect(source.selectedEventGroupRows).toEqual({
      headerIndex: 2,
      bottomIndex: 3,
    });

    setSelection(undefined);
    flushSync();
    expect(source.selectedEventGroup).toBeUndefined();
    expect(source.selectedEventGroupRows).toBeUndefined();
    expect(rowIds(source)).toEqual([
      'a:event-group:label:A',
      'a:event-group:label:B',
      'b:event-group:label:A',
      'c:event-group:label:C',
    ]);
  });

  it('has no selected event group when the selection is not in the rows', () => {
    const { source } = makeSource(rangeOfThree(), {
      eventGroupsVisible: true,
      selection: { runId: 'c', key: 'label:A' },
    });

    expect(source.selectedEventGroup).toBeUndefined();
    expect(rowIds(source)).toEqual([
      'a:event-group:label:A',
      'a:event-group:label:B',
      'b:event-group:label:A',
      'c:event-group:label:C',
    ]);
  });

  it('has no selected event group while event groups are hidden', () => {
    const { source } = makeSource(rangeOfThree(), {
      selection: { runId: 'b', key: 'label:A' },
    });

    expect(source.selectedEventGroup).toBeUndefined();
  });

  it('lists each key once, labelled from the newest Run that has it', () => {
    const runs = rangeOfThree();
    const { source } = makeSource(runs);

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
    expect(optionA.group).toBe(runs[1].history.eventGroupOptions[0].group);
  });

  it('has user-defined event groups when any Run in the range has them', () => {
    const plain = makeTestRun('a', groupedRunEvents({})).run;
    const grouped = makeTestRun(
      'b',
      groupedRunEvents({ activityGroup: 'A' }),
    ).run;

    expect(makeSource([plain]).source.hasUserDefinedEventGroups).toBe(false);
    expect(makeSource([plain, grouped]).source.hasUserDefinedEventGroups).toBe(
      true,
    );
  });
});
