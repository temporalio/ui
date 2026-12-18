import { describe, expect, it } from 'vitest';

import {
  extendRange,
  getPreviousRunId,
  handOff,
  runIdsInRange,
  type RunRange,
} from './run-range';

const runIds = (count: number) =>
  Array.from({ length: count }, (_, index) => `run-${index + 1}`);

const range = (oldest: number, newest: number): RunRange => ({
  oldestRunId: `run-${oldest}`,
  newestRunId: `run-${newest}`,
});

describe('runIdsInRange', () => {
  it('lists the range in chain order', () => {
    expect(runIdsInRange(range(2, 4), runIds(5))).toEqual([
      'run-2',
      'run-3',
      'run-4',
    ]);
  });

  it('lists a range of one', () => {
    expect(runIdsInRange(range(5, 5), runIds(5))).toEqual(['run-5']);
  });

  it('is empty when an end is outside the window', () => {
    expect(runIdsInRange(range(2, 7), runIds(5))).toEqual([]);
  });
});

describe('extendRange', () => {
  it.each([
    {
      why: 'extends the oldest end to an older Run',
      from: range(4, 6),
      runId: 'run-2',
      expected: range(2, 6),
    },
    {
      why: 'extends the newest end to a newer Run',
      from: range(4, 6),
      runId: 'run-8',
      expected: range(4, 8),
    },
    {
      why: 'extends a range of one to an older Run',
      from: range(5, 5),
      runId: 'run-3',
      expected: range(3, 5),
    },
    {
      why: 'extends a range of one to a newer Run',
      from: range(5, 5),
      runId: 'run-7',
      expected: range(5, 7),
    },
    {
      why: 'shrinks from the nearer oldest end',
      from: range(2, 8),
      runId: 'run-3',
      expected: range(3, 8),
    },
    {
      why: 'shrinks from the nearer newest end',
      from: range(2, 8),
      runId: 'run-7',
      expected: range(2, 7),
    },
    {
      why: 'moves the oldest end on a tie',
      from: range(2, 8),
      runId: 'run-5',
      expected: range(5, 8),
    },
    {
      why: 'leaves the range alone for a Run outside the window',
      from: range(3, 5),
      runId: 'run-42',
      expected: range(3, 5),
    },
  ])('$why', ({ from, runId, expected }) => {
    expect(extendRange(from, runIds(9), runId)).toEqual(expected);
  });
});

describe('getPreviousRunId', () => {
  it('is the Run before the oldest end', () => {
    expect(getPreviousRunId(range(4, 7), runIds(9))).toBe('run-3');
  });

  it("is undefined at the window's oldest Run", () => {
    expect(getPreviousRunId(range(1, 3), runIds(9))).toBeUndefined();
  });
});

describe('handOff', () => {
  it.each([
    {
      why: 'extends a Live range of one to the successor',
      from: range(5, 5),
      window: runIds(6),
      successorRunId: 'run-6',
      expected: range(5, 6),
    },
    {
      why: 'keeps the oldest end of a Live range',
      from: range(2, 5),
      window: runIds(6),
      successorRunId: 'run-6',
      expected: range(2, 6),
    },
    {
      why: 'leaves a pinned range where it is',
      from: range(2, 4),
      window: runIds(6),
      successorRunId: 'run-6',
      expected: range(2, 4),
    },
    {
      why: 'grows a Live range to 11 Runs',
      from: range(1, 10),
      window: runIds(11),
      successorRunId: 'run-11',
      expected: range(1, 11),
    },
    {
      why: 'slides the oldest end past 11 Runs',
      from: range(1, 11),
      window: runIds(12),
      successorRunId: 'run-12',
      expected: range(2, 12),
    },
    {
      why: 'slides a longer selected Live range by one',
      from: range(1, 20),
      window: runIds(21),
      successorRunId: 'run-21',
      expected: range(2, 21),
    },
    {
      why: 'leaves the range alone for a successor outside the window',
      from: range(5, 5),
      window: runIds(5),
      successorRunId: 'run-6',
      expected: range(5, 5),
    },
    {
      why: 'treats no range as a Live range of one at the predecessor',
      from: undefined,
      window: runIds(6),
      successorRunId: 'run-6',
      expected: range(5, 6),
    },
    {
      why: 'keeps no range when the successor has no predecessor in the window',
      from: undefined,
      window: ['run-6'],
      successorRunId: 'run-6',
      expected: undefined,
    },
  ])('$why', ({ from, window, successorRunId, expected }) => {
    expect(handOff(from, window, successorRunId)).toEqual(expected);
  });
});
