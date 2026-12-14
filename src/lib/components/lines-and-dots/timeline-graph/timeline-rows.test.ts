import { afterEach, describe, expect, it } from 'vitest';

import { allEventTypeOptions } from '$lib/models/event-history/get-event-categorization';
import { makeTimerStarted } from '$lib/services/test-helpers/synthetic-events';
import type { EventTypeCategory } from '$lib/types/events';

import { getTimelineGroups } from './timeline-partition';
import { GroupRow, rowId, type TimelineRow } from './timeline-row';
import {
  combineRunRows,
  createRunRowBuilder,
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
