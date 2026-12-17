import { describe, expect, it, vi } from 'vitest';

import { LIVE_RANGE_RUN_LIMIT, type RunRange } from './run-range';
import type { ChainEvent, ChainStatus } from './types';

import {
  RunRangeSelection,
  type RunRangeSelectionChain,
} from './run-range-selection.svelte';

const runId = (index: number) => `run-${index}`;

const range = (oldest: number, newest: number): RunRange => ({
  oldestRunId: runId(oldest),
  newestRunId: runId(newest),
});

const createFakeChain = (runCount: number) => {
  const listeners = new Set<(event: ChainEvent) => void>();
  const state = $state({
    runIds: Array.from({ length: runCount }, (_, index) => runId(index + 1)),
    status: 'ready' as ChainStatus,
  });
  const prioritizeRange = vi.fn<(runIds: readonly string[]) => void>();
  const chain: RunRangeSelectionChain = {
    get runs() {
      return state.runIds.map((id) => ({ runId: id }));
    },
    get latestRunId() {
      return state.runIds.at(-1) ?? null;
    },
    get status() {
      return state.status;
    },
    prioritizeRange,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  const handOffTo = (successorRunId: string) => {
    state.runIds = [...state.runIds, successorRunId];
    for (const listener of listeners) {
      listener({ type: 'handOff', runId: successorRunId });
    }
  };
  const close = () => {
    state.status = 'closed';
  };
  return { chain, prioritizeRange, handOffTo, close, listeners };
};

describe('RunRangeSelection', () => {
  it('starts Live at the Latest Run without prioritizing', () => {
    const { chain, prioritizeRange } = createFakeChain(3);
    const selection = new RunRangeSelection(chain);

    expect(selection.range).toEqual(range(3, 3));
    expect(selection.runIds).toEqual([runId(3)]);
    expect(selection.newestRunId).toBe(runId(3));
    expect(selection.endsAtLatestRun).toBe(true);
    expect(selection.isLive).toBe(true);
    expect(selection.generation).toBe(0);
    expect(prioritizeRange).not.toHaveBeenCalled();
  });

  it('has no range until the chain has a Latest Run', () => {
    const { chain } = createFakeChain(0);
    const selection = new RunRangeSelection(chain);

    expect(selection.range).toBeUndefined();
    expect(selection.runIds).toEqual([]);
    expect(selection.newestRunId).toBeNull();
    expect(selection.endsAtLatestRun).toBe(false);
    expect(selection.isLive).toBe(false);
  });

  describe('select', () => {
    it('selects a range of one, prioritizes it and starts a new generation', () => {
      const { chain, prioritizeRange } = createFakeChain(5);
      const selection = new RunRangeSelection(chain);

      selection.select(runId(2), { extend: false });

      expect(selection.range).toEqual(range(2, 2));
      expect(selection.endsAtLatestRun).toBe(false);
      expect(selection.isLive).toBe(false);
      expect(selection.generation).toBe(1);
      expect(prioritizeRange).toHaveBeenLastCalledWith([runId(2)]);
    });

    it('does nothing when the Run is already the whole range', () => {
      const { chain, prioritizeRange } = createFakeChain(5);
      const selection = new RunRangeSelection(chain);
      selection.select(runId(2), { extend: false });
      prioritizeRange.mockClear();

      selection.select(runId(2), { extend: false });

      expect(selection.generation).toBe(1);
      expect(prioritizeRange).not.toHaveBeenCalled();
    });

    it('extends the range without starting a new generation', () => {
      const { chain, prioritizeRange } = createFakeChain(5);
      const selection = new RunRangeSelection(chain);
      selection.select(runId(2), { extend: false });

      selection.select(runId(4), { extend: true });

      expect(selection.range).toEqual(range(2, 4));
      expect(selection.runIds).toEqual([runId(2), runId(3), runId(4)]);
      expect(selection.generation).toBe(1);
      expect(prioritizeRange).toHaveBeenLastCalledWith([
        runId(2),
        runId(3),
        runId(4),
      ]);
    });

    it('extends the opening Live range', () => {
      const { chain } = createFakeChain(5);
      const selection = new RunRangeSelection(chain);

      selection.select(runId(3), { extend: true });

      expect(selection.range).toEqual(range(3, 5));
      expect(selection.endsAtLatestRun).toBe(true);
      expect(selection.generation).toBe(0);
    });

    it('does nothing when extending changes nothing', () => {
      const { chain, prioritizeRange } = createFakeChain(5);
      const selection = new RunRangeSelection(chain);

      selection.select(runId(5), { extend: true });

      expect(prioritizeRange).not.toHaveBeenCalled();
    });
  });

  describe('jumpToLive', () => {
    it('selects the Latest Run in a new generation', () => {
      const { chain, prioritizeRange } = createFakeChain(5);
      const selection = new RunRangeSelection(chain);
      selection.select(runId(1), { extend: false });
      selection.select(runId(3), { extend: true });

      selection.jumpToLive();

      expect(selection.range).toEqual(range(5, 5));
      expect(selection.endsAtLatestRun).toBe(true);
      expect(selection.generation).toBe(2);
      expect(prioritizeRange).toHaveBeenLastCalledWith([runId(5)]);
    });

    it('does nothing when already Live at the Latest Run', () => {
      const { chain } = createFakeChain(5);
      const selection = new RunRangeSelection(chain);

      selection.jumpToLive();

      expect(selection.generation).toBe(0);
    });
  });

  it('ends at the Latest Run but is not live once the chain closes', () => {
    const { chain, close } = createFakeChain(3);
    const selection = new RunRangeSelection(chain);

    close();

    expect(selection.endsAtLatestRun).toBe(true);
    expect(selection.isLive).toBe(false);
  });

  describe('hand-off', () => {
    it('extends the opening range to the successor', () => {
      const { chain, prioritizeRange, handOffTo } = createFakeChain(3);
      const selection = new RunRangeSelection(chain);

      handOffTo(runId(4));

      expect(selection.range).toEqual(range(3, 4));
      expect(selection.generation).toBe(0);
      expect(prioritizeRange).toHaveBeenLastCalledWith([runId(3), runId(4)]);
    });

    it('extends a Live range to the successor', () => {
      const { chain, handOffTo } = createFakeChain(5);
      const selection = new RunRangeSelection(chain);
      selection.select(runId(3), { extend: true });

      handOffTo(runId(6));

      expect(selection.range).toEqual(range(3, 6));
      expect(selection.endsAtLatestRun).toBe(true);
      expect(selection.generation).toBe(0);
    });

    it('slides a Live range at the limit forward', () => {
      const { chain, handOffTo } = createFakeChain(LIVE_RANGE_RUN_LIMIT);
      const selection = new RunRangeSelection(chain);
      selection.select(runId(1), { extend: true });

      handOffTo(runId(LIVE_RANGE_RUN_LIMIT + 1));

      expect(selection.range).toEqual(range(2, LIVE_RANGE_RUN_LIMIT + 1));
      expect(selection.runIds).toHaveLength(LIVE_RANGE_RUN_LIMIT);
    });

    it('leaves a pinned range where it is', () => {
      const { chain, prioritizeRange, handOffTo } = createFakeChain(5);
      const selection = new RunRangeSelection(chain);
      selection.select(runId(2), { extend: false });
      prioritizeRange.mockClear();

      handOffTo(runId(6));

      expect(selection.range).toEqual(range(2, 2));
      expect(selection.endsAtLatestRun).toBe(false);
      expect(prioritizeRange).not.toHaveBeenCalled();
    });

    it('has the range extended before later listeners hear of the hand-off', () => {
      const { chain, handOffTo } = createFakeChain(3);
      const selection = new RunRangeSelection(chain);
      const rangesHeard: (RunRange | undefined)[] = [];
      chain.subscribe(() => rangesHeard.push(selection.range));

      handOffTo(runId(4));

      expect(rangesHeard).toEqual([range(3, 4)]);
    });

    it('stops following hand-offs once disposed', () => {
      const { chain, handOffTo, listeners } = createFakeChain(3);
      const selection = new RunRangeSelection(chain);
      selection.select(runId(1), { extend: true });

      selection.dispose();
      handOffTo(runId(4));

      expect(listeners.size).toBe(0);
      expect(selection.range).toEqual(range(1, 3));
    });
  });
});
