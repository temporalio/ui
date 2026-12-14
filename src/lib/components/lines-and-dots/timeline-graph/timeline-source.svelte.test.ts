import { flushSync } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';

import { makeTimerStarted } from '$lib/services/test-helpers/synthetic-events';

import type { TimelineRun } from './timeline-run';

import {
  closedRunEvents,
  makeTestRun,
  openRunEvents,
} from './test-helpers/make-test-run.svelte';
import { TimelineSource } from './timeline-source.svelte';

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
    expect(source.descMinId).toBe(6);
    expect(source.latestEventTimeMs).toBe(open.run.latestEventTimeMs);
    expect(source.firstEventTime).toBe(closed.run.firstEventTime);

    open.setStatus({ kind: 'loaded' });
    flushSync();
    expect(source.loading).toBe(false);
    expect(source.loaded).toBe(true);
  });

  it('estimates the total from unloaded Runs’ expected events', () => {
    const open = testRun('run-a', openRunEvents(), {
      kind: 'loading',
      descMinId: 0,
      totalExpectedEvents: 40,
    });
    const { source } = makeSource([open.run]);
    expect(source.estimatedTotalGroups).toBe(20);

    open.setStatus({ kind: 'loaded' });
    flushSync();
    expect(source.estimatedTotalGroups).toBe(source.rows.length);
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
