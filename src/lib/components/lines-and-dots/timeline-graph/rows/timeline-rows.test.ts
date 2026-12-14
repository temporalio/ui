import { afterEach, describe, expect, it } from 'vitest';

import type { EventGroup } from '$lib/models/event-groups/event-groups';
import { allEventTypeOptions } from '$lib/models/event-history/get-event-categorization';
import { makeTimerStarted } from '$lib/services/test-helpers/synthetic-events';
import type { EventTypeCategory } from '$lib/types/events';

import { GroupRow, rowId, type TimelineRow } from './timeline-row';
import {
  combineRunRows,
  createRunRowBuilder,
  getTimelineGroups,
  joinTimelineGroupPartition,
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
      expect(row).toBeInstanceOf(GroupRow);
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
  ])('joins to getTimelineGroups for one Run when %s', (_, status) => {
    const { run } = testRun('run-a', openRunEvents(), status);
    const runRows = createRunRowBuilder(run).groupRows(filters());
    const loaded = status.kind === 'loaded';
    const descMinId = status.kind === 'loaded' ? 0 : status.descMinId;

    for (const reverseSort of [false, true]) {
      expect(ids(combineRunRows([runRows], reverseSort))).toEqual(
        getTimelineGroups(run.lazyGroups, reverseSort, loaded, descMinId).map(
          (group) => rowId('run-a', group.id),
        ),
      );
    }
  });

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
  it('puts every Run’s pending rows first, then the rest in Run order', () => {
    const closed = testRun('run-a', closedRunEvents());
    const open = testRun('run-b', openRunEvents());
    const runRows = [
      createRunRowBuilder(closed.run).groupRows(filters()),
      createRunRowBuilder(open.run).groupRows(filters()),
    ];

    expect(ids(combineRunRows(runRows, false))).toEqual([
      'run-b:8',
      'run-a:5',
      'run-a:8',
      'run-b:5',
      'run-b:6',
    ]);
    expect(ids(combineRunRows(runRows, true))).toEqual([
      'run-a:5',
      'run-a:8',
      'run-b:5',
      'run-b:6',
      'run-b:8',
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

// ---------------------------------------------------------------------------
// getTimelineGroups while loading
// ---------------------------------------------------------------------------

describe('getTimelineGroups while loading', () => {
  describe('when descMinId is 0 (no descending page yet)', () => {
    it('returns the original array unchanged (no sort applied)', () => {
      const groups = [
        pendingGroup(3605),
        doneGroup(10000),
        pendingGroup(20000),
      ];
      const result = getTimelineGroups(groups, true, false, 0);
      expect(result.map((g) => g.id)).toEqual(['3605', '10000', '20000']);
    });
  });

  describe('ascending section false-pending — the "timer jump" bug', () => {
    // The core regression: a group whose companion hasn't been fetched yet by
    // the ascending cursor gets isPending=true.  Its id is BELOW descMinId,
    // meaning the descending cursor hasn't reached it yet either, so we can't
    // know whether it's genuinely open.  It must stay at its natural position.
    it('does not hoist ascending-section pending groups (id < descMinId) in descending display', () => {
      //                  descMinId = 29874
      // event 3605 is in the ascending section — companion not loaded yet
      const groups = [pendingGroup(3605), doneGroup(25000), doneGroup(30000)];
      const result = getTimelineGroups(groups, true, false, 29874);
      // 3605 must stay first (natural event-ID order)
      expect(result.map((g) => g.id)).toEqual(['3605', '25000', '30000']);
    });

    it('does not hoist ascending-section pending groups in ascending display', () => {
      const groups = [pendingGroup(3605), doneGroup(25000), doneGroup(30000)];
      const result = getTimelineGroups(groups, false, false, 29874);
      expect(result.map((g) => g.id)).toEqual(['3605', '25000', '30000']);
    });
  });

  describe('descending-section genuinely pending (id >= descMinId)', () => {
    // A group at id >= descMinId is in the portion of the timeline already
    // covered by the descending cursor.  If it's still pending, it's genuinely
    // open (the companion doesn't exist yet, e.g. a running timer).
    it('hoists genuinely pending groups to the END in descending display (= top of screen)', () => {
      //                  descMinId = 29874
      // event 30000 is in the descending section and still pending
      const groups = [doneGroup(3605), doneGroup(25000), pendingGroup(30000)];
      const result = getTimelineGroups(groups, true, false, 29874);
      // pending group must move to END → rendered at top of descending view
      expect(result.map((g) => g.id)).toEqual(['3605', '25000', '30000']);
    });

    it('hoists genuinely pending groups to the START in ascending display (= top of screen)', () => {
      const groups = [doneGroup(3605), doneGroup(25000), pendingGroup(30000)];
      const result = getTimelineGroups(groups, false, false, 29874);
      // pending group must move to START → rendered at top of ascending view
      expect(result.map((g) => g.id)).toEqual(['30000', '3605', '25000']);
    });
  });

  describe('mixed ascending and descending pending groups', () => {
    it('only hoists descending-section pending; leaves ascending-section pending in place', () => {
      // ascending:  3605 (pending — companion not yet fetched)
      // ascending:  15000 (done)
      // descending: 30000 (genuinely pending running timer)
      // descending: 31500 (done)
      // descMinId = 29874
      const groups = [
        pendingGroup(3605),
        doneGroup(15000),
        pendingGroup(30000),
        doneGroup(31500),
      ];
      const result = getTimelineGroups(groups, true, false, 29874);
      // 3605 stays at natural position; 30000 moves to end (top of descending view)
      expect(result.map((g) => g.id)).toEqual([
        '3605',
        '15000',
        '31500',
        '30000',
      ]);
    });

    it('handles multiple genuinely pending groups in descending display', () => {
      const groups = [
        doneGroup(3000),
        pendingGroup(30000),
        doneGroup(30500),
        pendingGroup(31000),
        doneGroup(31500),
      ];
      const result = getTimelineGroups(groups, true, false, 29874);
      // pending 30000 and 31000 both move to end; relative order preserved
      expect(result.map((g) => g.id)).toEqual([
        '3000',
        '30500',
        '31500',
        '30000',
        '31000',
      ]);
    });
  });

  describe('boundary: descMinId exactly equals a group id', () => {
    it('treats group at exactly descMinId as a descending-section group', () => {
      const groups = [doneGroup(3605), pendingGroup(29874), doneGroup(31000)];
      const result = getTimelineGroups(groups, true, false, 29874);
      // 29874 >= 29874 → genuinely pending → hoisted to end
      expect(result.map((g) => g.id)).toEqual(['3605', '31000', '29874']);
    });

    it('treats group one below descMinId as ascending-section (not hoisted)', () => {
      const groups = [pendingGroup(29873), doneGroup(30000), doneGroup(31000)];
      const result = getTimelineGroups(groups, true, false, 29874);
      // 29873 < 29874 → ascending-section → not hoisted
      expect(result.map((g) => g.id)).toEqual(['29873', '30000', '31000']);
    });
  });

  describe('no-op cases', () => {
    it('returns original order when no groups are pending', () => {
      const groups = [doneGroup(1000), doneGroup(20000), doneGroup(30000)];
      expect(
        getTimelineGroups(groups, true, false, 29874).map((g) => g.id),
      ).toEqual(['1000', '20000', '30000']);
    });

    it('handles empty array', () => {
      expect(getTimelineGroups([], true, false, 29874)).toEqual([]);
    });

    it('does not mutate the input array', () => {
      const groups = [doneGroup(3000), pendingGroup(30000), doneGroup(31000)];
      const copy = [...groups];
      getTimelineGroups(groups, true, false, 29874);
      expect(groups).toEqual(copy);
    });
  });
});

// ---------------------------------------------------------------------------
// getTimelineGroups once loaded, and its loading gate
// ---------------------------------------------------------------------------

describe('getTimelineGroups', () => {
  it('lifts every pending group once loaded', () => {
    // After full load, genuinely pending groups must appear at top regardless
    // of their event ID — no descMinId gate applies.
    const groups = [doneGroup(3605), doneGroup(15000), pendingGroup(30000)];
    const result = getTimelineGroups(groups, true, true, 29874);
    expect(result.map((g) => g.id)).toEqual(['3605', '15000', '30000']);
  });

  it('applies the descMinId gate while loading', () => {
    // During loading, ascending-section pending must NOT be hoisted
    const groups = [pendingGroup(3605), doneGroup(15000), doneGroup(30000)];
    const result = getTimelineGroups(groups, true, false, 29874);
    expect(result.map((g) => g.id)).toEqual(['3605', '15000', '30000']);
  });

  it('returns groups as-is when loading and descMinId is 0', () => {
    const groups = [pendingGroup(3605), doneGroup(15000), pendingGroup(30000)];
    const result = getTimelineGroups(groups, true, false, 0);
    expect(result.map((g) => g.id)).toEqual(['3605', '15000', '30000']);
  });
});

describe('partitionTimelineGroups', () => {
  const groups = [
    doneGroup(1),
    pendingGroup(2),
    doneGroup(3),
    pendingGroup(4),
    doneGroup(5),
  ];

  it.each([
    { fetchComplete: true, descMinId: 0 },
    { fetchComplete: false, descMinId: 0 },
    { fetchComplete: false, descMinId: 3 },
  ])(
    'joins to getTimelineGroups (fetchComplete $fetchComplete, descMinId $descMinId)',
    ({ fetchComplete, descMinId }) => {
      for (const reverseSort of [false, true]) {
        const partition = partitionTimelineGroups(
          groups,
          fetchComplete,
          descMinId,
        );
        expect(joinTimelineGroupPartition(partition, reverseSort)).toEqual(
          getTimelineGroups(groups, reverseSort, fetchComplete, descMinId),
        );
      }
    },
  );

  it('only treats pending groups past descMinId as pending while loading', () => {
    expect(partitionTimelineGroups(groups, false, 3)).toEqual({
      pending: [groups[3]],
      rest: [groups[0], groups[1], groups[2], groups[4]],
    });
  });
});
