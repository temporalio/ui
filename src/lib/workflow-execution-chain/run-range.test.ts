import { describe, expect, it } from 'vitest';

import {
  extendRange,
  extendToPreviousRun,
  handOff,
  isLiveRange,
  isSameRange,
  jumpToLive,
  LIVE_RANGE_RUN_LIMIT,
  runIdsInRange,
  type RunRange,
  selectPreviousRun,
  selectRun,
} from './run-range';

const runIds = (count: number) =>
  Array.from({ length: count }, (_, index) => `run-${index + 1}`);

const range = (oldest: number, newest: number): RunRange => ({
  oldestRunId: `run-${oldest}`,
  newestRunId: `run-${newest}`,
});

describe('selectRun', () => {
  it('selects a range of one', () => {
    expect(selectRun('run-3')).toEqual(range(3, 3));
  });
});

describe('jumpToLive', () => {
  it('selects a range of one at the Latest Run', () => {
    expect(jumpToLive('run-9')).toEqual(range(9, 9));
  });
});

describe('isSameRange', () => {
  it('compares both ends', () => {
    expect(isSameRange(range(2, 4), range(2, 4))).toBe(true);
    expect(isSameRange(range(2, 4), range(2, 5))).toBe(false);
    expect(isSameRange(range(2, 4), range(1, 4))).toBe(false);
  });
});

describe('isLiveRange', () => {
  it('is live when the range ends at the Latest Run of an open chain', () => {
    expect(isLiveRange(range(3, 5), 'run-5', true)).toBe(true);
  });

  it('is pinned when the range ends before the Latest Run', () => {
    expect(isLiveRange(range(3, 4), 'run-5', true)).toBe(false);
  });

  it('is not live once the chain is closed', () => {
    expect(isLiveRange(range(3, 5), 'run-5', false)).toBe(false);
  });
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
  const window = runIds(9);

  it('extends the oldest end to an older Run', () => {
    expect(extendRange(range(4, 6), window, 'run-2')).toEqual(range(2, 6));
  });

  it('extends the newest end to a newer Run', () => {
    expect(extendRange(range(4, 6), window, 'run-8')).toEqual(range(4, 8));
  });

  it('extends a range of one either way', () => {
    expect(extendRange(range(5, 5), window, 'run-3')).toEqual(range(3, 5));
    expect(extendRange(range(5, 5), window, 'run-7')).toEqual(range(5, 7));
  });

  it('shrinks from the nearer end', () => {
    expect(extendRange(range(2, 8), window, 'run-3')).toEqual(range(3, 8));
    expect(extendRange(range(2, 8), window, 'run-7')).toEqual(range(2, 7));
  });

  it('moves the oldest end on a tie', () => {
    expect(extendRange(range(2, 8), window, 'run-5')).toEqual(range(5, 8));
  });

  it('keeps a Live range live on a tie', () => {
    const live = range(3, 9);
    const extended = extendRange(live, window, 'run-6');

    expect(extended).toEqual(range(6, 9));
    expect(isLiveRange(extended, 'run-9', true)).toBe(true);
  });

  it('pins a Live range shrunk from its newest end', () => {
    const extended = extendRange(range(3, 9), window, 'run-8');

    expect(extended).toEqual(range(3, 8));
    expect(isLiveRange(extended, 'run-9', true)).toBe(false);
  });

  it('leaves the range alone for a Run outside the window', () => {
    expect(extendRange(range(3, 5), window, 'run-42')).toEqual(range(3, 5));
  });
});

describe('selectPreviousRun', () => {
  it('selects a range of one at the Run before the oldest end', () => {
    expect(selectPreviousRun(range(4, 7), runIds(9))).toEqual(range(3, 3));
  });

  it("is null at the window's oldest Run", () => {
    expect(selectPreviousRun(range(1, 3), runIds(9))).toBeNull();
  });
});

describe('extendToPreviousRun', () => {
  it('extends the oldest end by one', () => {
    expect(extendToPreviousRun(range(4, 7), runIds(9))).toEqual(range(3, 7));
  });

  it("is null at the window's oldest Run", () => {
    expect(extendToPreviousRun(range(1, 3), runIds(9))).toBeNull();
  });
});

describe('handOff', () => {
  it('extends a Live range of one to the successor', () => {
    expect(handOff(range(5, 5), runIds(6), 'run-6')).toEqual(range(5, 6));
  });

  it('keeps the oldest end of a Live range', () => {
    expect(handOff(range(2, 5), runIds(6), 'run-6')).toEqual(range(2, 6));
  });

  it('leaves a pinned range where it is', () => {
    expect(handOff(range(2, 4), runIds(6), 'run-6')).toEqual(range(2, 4));
  });

  it(`grows a Live range to ${LIVE_RANGE_RUN_LIMIT} Runs`, () => {
    const window = runIds(LIVE_RANGE_RUN_LIMIT);

    expect(handOff(range(1, 10), window, 'run-11')).toEqual(range(1, 11));
  });

  it(`slides the oldest end past ${LIVE_RANGE_RUN_LIMIT} Runs`, () => {
    const window = runIds(12);

    expect(handOff(range(1, 11), window, 'run-12')).toEqual(range(2, 12));
  });

  it('slides a longer selected Live range by one', () => {
    const window = runIds(21);

    expect(handOff(range(1, 20), window, 'run-21')).toEqual(range(2, 21));
  });

  it('leaves the range alone for a Run outside the window', () => {
    expect(handOff(range(5, 5), runIds(5), 'run-6')).toEqual(range(5, 5));
  });

  it('treats no range as a Live range of one at the predecessor', () => {
    expect(handOff(undefined, runIds(6), 'run-6')).toEqual(range(5, 6));
  });

  it('keeps no range when the successor has no predecessor in the window', () => {
    expect(handOff(undefined, ['run-6'], 'run-6')).toBeUndefined();
  });
});
