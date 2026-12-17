import { afterEach, describe, expect, it } from 'vitest';

import type { EventGroup } from '$lib/models/event-groups/event-groups';
import { allEventTypeOptions } from '$lib/models/event-history/get-event-categorization';
import { makeTimerStarted } from '$lib/services/test-helpers/synthetic-events';
import type { EventTypeCategory } from '$lib/types/events';

import { rowId, type TimelineRow } from './timeline-row';
import {
  combineRunRows,
  createRunRowBuilder,
  getRunSections,
  partitionTimelineGroups,
  type RowFilters,
} from './timeline-rows';
import type { TimelineRunStatus } from './timeline-run';

import {
  closedRunEvents,
  makeTestRun,
  openRunEvents,
} from './test-helpers/make-test-run.svelte';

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

const allEventTypes: EventTypeCategory[] = allEventTypeOptions.map(
  ({ value }) => value,
);

const filters = (overrides: Partial<RowFilters> = {}): RowFilters => ({
  eventTypes: allEventTypes,
  failedOrPendingOnly: false,
  eventGroupKeys: [],
  ...overrides,
});

const ids = (rows: TimelineRow[]) => rows.map((row) => row.id);

describe('rowId', () => {
  it('qualifies a group ID by its Run', () => {
    expect(rowId('run-a', '5')).toBe('run-a:5');
  });
});

describe('createRunRowBuilder groupRows', () => {
  it('wraps each group in a GroupRow with a Run-qualified ID', () => {
    const { run } = testRun('run-a', closedRunEvents());
    const { pending, rest } = createRunRowBuilder(run).groupRows(filters());

    expect(pending).toEqual([]);
    expect(ids(rest)).toEqual(['run-a:5', 'run-a:8']);
    for (const row of rest) {
      expect(row.kind).toBe('group');
      expect(row.runId).toBe('run-a');
    }
  });

  it.each<[string, TimelineRunStatus]>([
    ['loaded', { kind: 'loaded' }],
    ['loading', { kind: 'loading', descMinId: 0, totalExpectedEvents: 0 }],
    [
      'loading with a descending page',
      { kind: 'loading', descMinId: 6, totalExpectedEvents: 0 },
    ],
  ])(
    'puts pending rows on top in both sorts for one Run when %s',
    (_, status) => {
      const { run } = testRun('run-a', openRunEvents(), status);
      const runRows = createRunRowBuilder(run).groupRows(filters());
      const loaded = status.kind === 'loaded';
      const descMinId = status.kind === 'loaded' ? 0 : status.descMinId;
      const { pending, rest } = partitionTimelineGroups(
        run.lazyGroups,
        loaded,
        descMinId,
      );
      const toRowIds = (groups: typeof pending) =>
        groups.map((group) => rowId('run-a', group.id));

      expect(ids(combineRunRows([runRows], false))).toEqual([
        ...toRowIds(pending),
        ...toRowIds(rest),
      ]);
      expect(ids(combineRunRows([runRows], true))).toEqual([
        ...toRowIds(pending).toReversed(),
        ...toRowIds(rest).toReversed(),
      ]);
    },
  );

  it('keeps only failed or pending rows, but scales over every group', () => {
    const { run } = testRun('run-a', openRunEvents());
    const runRows = createRunRowBuilder(run).groupRows(
      filters({ failedOrPendingOnly: true }),
    );

    expect(ids([...runRows.pending, ...runRows.rest])).toEqual(['run-a:8']);
    expect(
      createRunRowBuilder(run).groupSpans(
        filters({ failedOrPendingOnly: true }),
      ),
    ).toHaveLength(3);
  });

  it('returns the same arrays while the Run and filters are unchanged', () => {
    const { run } = testRun('run-a', closedRunEvents());
    const builder = createRunRowBuilder(run);
    const sameFilters = filters();

    const first = builder.groupRows(sameFilters);
    const second = builder.groupRows({ ...sameFilters });

    expect(second.rest).toBe(first.rest);
    expect(builder.groupSpans({ ...sameFilters })).toBe(
      builder.groupSpans(sameFilters),
    );
  });

  it('keeps each row’s identity when the Run takes a batch', async () => {
    const open = testRun('run-a', openRunEvents());
    const builder = createRunRowBuilder(open.run);
    const before = builder.groupRows(filters());

    open.buffer.ingestHistoryEvent(makeTimerStarted(9));
    await Promise.resolve();
    const after = builder.groupRows(filters());

    expect(ids(after.pending)).toContain('run-a:9');
    expect(after.rest[0]).toBe(before.rest[0]);
  });
});

describe('combineRunRows', () => {
  it('gives each Run a section with its pending rows first, in on-screen order', () => {
    const closed = testRun('run-a', closedRunEvents());
    const open = testRun('run-b', openRunEvents());
    const runRows = [
      createRunRowBuilder(closed.run).groupRows(filters()),
      createRunRowBuilder(open.run).groupRows(filters()),
    ];

    expect(ids(combineRunRows(runRows, false))).toEqual([
      'run-a:5',
      'run-a:8',
      'run-b:8',
      'run-b:5',
      'run-b:6',
    ]);
    expect(ids(combineRunRows(runRows, true))).toEqual([
      'run-b:8',
      'run-b:6',
      'run-b:5',
      'run-a:8',
      'run-a:5',
    ]);
  });
});

describe('getRunSections', () => {
  const loading: TimelineRunStatus = {
    kind: 'loading',
    descMinId: 0,
    totalExpectedEvents: 20,
  };

  it('puts each Run’s header above its first row, in on-screen order', () => {
    const runs = [
      testRun('run-a', closedRunEvents()).run,
      testRun('run-b', openRunEvents()).run,
    ];
    const runRows = runs.map((run) =>
      createRunRowBuilder(run).groupRows(filters()),
    );

    expect(
      getRunSections(runs, runRows, { reverseSort: false, showGaps: true }),
    ).toEqual({
      runHeaders: [
        { runId: 'run-a', firstRowIndex: 0 },
        { runId: 'run-b', firstRowIndex: 2 },
      ],
      loadingGaps: [],
    });
    expect(
      getRunSections(runs, runRows, { reverseSort: true, showGaps: true })
        .runHeaders,
    ).toEqual([
      { runId: 'run-b', firstRowIndex: 0 },
      { runId: 'run-a', firstRowIndex: 3 },
    ]);
  });

  it('hides a Run whose rows are all filtered out', () => {
    const runs = [
      testRun('run-a', closedRunEvents()).run,
      testRun('run-b', openRunEvents()).run,
    ];
    const runRows = runs.map((run) =>
      createRunRowBuilder(run).groupRows(
        filters({ failedOrPendingOnly: true }),
      ),
    );

    expect(
      getRunSections(runs, runRows, { reverseSort: false, showGaps: true })
        .runHeaders,
    ).toEqual([{ runId: 'run-b', firstRowIndex: 0 }]);
  });

  it('keeps the header of a Run with no rows that is still loading', () => {
    const runs = [
      testRun('run-a', closedRunEvents(), loading).run,
      testRun('run-b', openRunEvents()).run,
    ];
    const runRows = runs.map((run) =>
      createRunRowBuilder(run).groupRows(
        filters({ failedOrPendingOnly: true }),
      ),
    );

    expect(
      getRunSections(runs, runRows, { reverseSort: false, showGaps: true }),
    ).toEqual({
      runHeaders: [
        { runId: 'run-a', firstRowIndex: 0 },
        { runId: 'run-b', firstRowIndex: 0 },
      ],
      loadingGaps: [
        { runId: 'run-a', kind: 'loading', index: 0, rowCount: 10 },
      ],
    });
  });

  it('shows every Run’s header when no Run has rows', () => {
    const runs = [
      testRun('run-a', closedRunEvents()).run,
      testRun('run-b', closedRunEvents()).run,
    ];
    const runRows = runs.map((run) =>
      createRunRowBuilder(run).groupRows(
        filters({ failedOrPendingOnly: true }),
      ),
    );

    expect(
      getRunSections(runs, runRows, { reverseSort: false, showGaps: true })
        .runHeaders,
    ).toEqual([
      { runId: 'run-a', firstRowIndex: 0 },
      { runId: 'run-b', firstRowIndex: 0 },
    ]);
  });
});

// Minimal EventGroup stubs — only the fields the sort cares about.
const stubGroup = (id: number, isPending: boolean): EventGroup =>
  ({
    id: String(id),
    isPending,
    initialEvent: { id: String(id) },
  }) as unknown as EventGroup;

const pendingGroup = (id: number) => stubGroup(id, true);
const doneGroup = (id: number) => stubGroup(id, false);

const partitionIds = (
  groups: EventGroup[],
  loaded: boolean,
  descMinId: number,
) => {
  const { pending, rest } = partitionTimelineGroups(groups, loaded, descMinId);
  return {
    pending: pending.map((group) => group.id),
    rest: rest.map((group) => group.id),
  };
};

describe('partitionTimelineGroups while loading', () => {
  it('lifts nothing with no descending page yet', () => {
    const groups = [pendingGroup(3605), doneGroup(10000), pendingGroup(20000)];
    expect(partitionIds(groups, false, 0)).toEqual({
      pending: [],
      rest: ['3605', '10000', '20000'],
    });
  });

  // The "timer jump" bug: a group whose companion the ascending cursor hasn't
  // fetched yet looks pending. Its ID is below descMinId, so the descending
  // cursor hasn't reached it either, and it must stay where it is.
  it('does not lift a pending group the descending cursor hasn’t reached', () => {
    const groups = [pendingGroup(3605), doneGroup(25000), doneGroup(30000)];
    expect(partitionIds(groups, false, 29874)).toEqual({
      pending: [],
      rest: ['3605', '25000', '30000'],
    });
  });

  // A pending group at or after descMinId is in the part the descending cursor
  // has covered, so it is genuinely open (a running timer, for example).
  it('lifts a pending group the descending cursor has reached', () => {
    const groups = [doneGroup(3605), doneGroup(25000), pendingGroup(30000)];
    expect(partitionIds(groups, false, 29874)).toEqual({
      pending: ['30000'],
      rest: ['3605', '25000'],
    });
  });

  it('lifts only the descending cursor’s pending groups when both kinds exist', () => {
    const groups = [
      pendingGroup(3605),
      doneGroup(15000),
      pendingGroup(30000),
      doneGroup(31500),
    ];
    expect(partitionIds(groups, false, 29874)).toEqual({
      pending: ['30000'],
      rest: ['3605', '15000', '31500'],
    });
  });

  it('keeps event-ID order on both sides', () => {
    const groups = [
      doneGroup(3000),
      pendingGroup(30000),
      doneGroup(30500),
      pendingGroup(31000),
      doneGroup(31500),
    ];
    expect(partitionIds(groups, false, 29874)).toEqual({
      pending: ['30000', '31000'],
      rest: ['3000', '30500', '31500'],
    });
  });

  it('treats a group at exactly descMinId as reached', () => {
    const groups = [doneGroup(3605), pendingGroup(29874), doneGroup(31000)];
    expect(partitionIds(groups, false, 29874).pending).toEqual(['29874']);
  });

  it('treats a group one below descMinId as not reached', () => {
    const groups = [pendingGroup(29873), doneGroup(30000), doneGroup(31000)];
    expect(partitionIds(groups, false, 29874).pending).toEqual([]);
  });

  it('handles no pending groups and no groups', () => {
    const groups = [doneGroup(1000), doneGroup(20000), doneGroup(30000)];
    expect(partitionIds(groups, false, 29874)).toEqual({
      pending: [],
      rest: ['1000', '20000', '30000'],
    });
    expect(partitionIds([], false, 29874)).toEqual({ pending: [], rest: [] });
  });

  it('does not mutate the input array', () => {
    const groups = [doneGroup(3000), pendingGroup(30000), doneGroup(31000)];
    const copy = [...groups];
    partitionTimelineGroups(groups, false, 29874);
    expect(groups).toEqual(copy);
  });
});

describe('partitionTimelineGroups', () => {
  it('lifts every pending group once loaded', () => {
    const groups = [pendingGroup(3605), doneGroup(15000), pendingGroup(30000)];
    expect(partitionIds(groups, true, 29874)).toEqual({
      pending: ['3605', '30000'],
      rest: ['15000'],
    });
  });

  it('only treats pending groups past descMinId as pending while loading', () => {
    const groups = [
      doneGroup(1),
      pendingGroup(2),
      doneGroup(3),
      pendingGroup(4),
      doneGroup(5),
    ];
    expect(partitionTimelineGroups(groups, false, 3)).toEqual({
      pending: [groups[3]],
      rest: [groups[0], groups[1], groups[2], groups[4]],
    });
  });
});
