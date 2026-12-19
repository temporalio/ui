import { describe, expect, it, vi } from 'vitest';

import type { RunRange } from './run-range';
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
  return { chain, prioritizeRange, handOffTo, close };
};

describe('RunRangeSelection', () => {
  it('starts Live at the Latest Run', () => {
    const { chain } = createFakeChain(3);
    const selection = new RunRangeSelection(chain);

    expect(selection.range).toEqual(range(3, 3));
    expect(selection.runIds).toEqual([runId(3)]);
    expect(selection.endsAtLatestRun).toBe(true);
    expect(selection.isLive).toBe(true);
  });

  it('has no range until the chain has a Latest Run', () => {
    const { chain } = createFakeChain(0);
    const selection = new RunRangeSelection(chain);

    expect(selection.range).toBeUndefined();
    expect(selection.runIds).toEqual([]);
    expect(selection.endsAtLatestRun).toBe(false);
    expect(selection.isLive).toBe(false);
  });

  it('ends at the Latest Run but is not live once the chain closes', () => {
    const { chain, close } = createFakeChain(3);
    const selection = new RunRangeSelection(chain);

    close();

    expect(selection.endsAtLatestRun).toBe(true);
    expect(selection.isLive).toBe(false);
  });

  it('prioritizes the range whenever it changes', () => {
    const { chain, prioritizeRange, handOffTo } = createFakeChain(5);
    const selection = new RunRangeSelection(chain);

    selection.select(runId(4), { extend: false });
    expect(prioritizeRange).toHaveBeenLastCalledWith([runId(4)]);

    selection.select(runId(5), { extend: true });
    expect(prioritizeRange).toHaveBeenLastCalledWith([runId(4), runId(5)]);

    handOffTo(runId(6));
    expect(prioritizeRange).toHaveBeenLastCalledWith([
      runId(4),
      runId(5),
      runId(6),
    ]);
  });

  it('neither prioritizes nor starts a new generation when nothing changes', () => {
    const { chain, prioritizeRange } = createFakeChain(5);
    const selection = new RunRangeSelection(chain);
    const openingGeneration = selection.generation;

    selection.jumpToLive();
    selection.select(runId(5), { extend: true });
    selection.select(runId(5), { extend: false });

    expect(selection.range).toEqual(range(5, 5));
    expect(selection.generation).toBe(openingGeneration);
    expect(prioritizeRange).not.toHaveBeenCalled();
  });

  describe('select', () => {
    it('selects a range of one in a new generation', () => {
      const { chain } = createFakeChain(5);
      const selection = new RunRangeSelection(chain);
      const openingGeneration = selection.generation;

      selection.select(runId(2), { extend: false });

      expect(selection.range).toEqual(range(2, 2));
      expect(selection.endsAtLatestRun).toBe(false);
      expect(selection.isLive).toBe(false);
      expect(selection.generation).not.toBe(openingGeneration);
    });

    it('extends the range in the same generation', () => {
      const { chain } = createFakeChain(5);
      const selection = new RunRangeSelection(chain);
      selection.select(runId(2), { extend: false });
      const selectedGeneration = selection.generation;

      selection.select(runId(4), { extend: true });

      expect(selection.range).toEqual(range(2, 4));
      expect(selection.runIds).toEqual([runId(2), runId(3), runId(4)]);
      expect(selection.generation).toBe(selectedGeneration);
    });

    it('extends the opening Live range', () => {
      const { chain } = createFakeChain(5);
      const selection = new RunRangeSelection(chain);
      const openingGeneration = selection.generation;

      selection.select(runId(3), { extend: true });

      expect(selection.range).toEqual(range(3, 5));
      expect(selection.endsAtLatestRun).toBe(true);
      expect(selection.generation).toBe(openingGeneration);
    });
  });

  it('jumpToLive selects the Latest Run in a new generation', () => {
    const { chain } = createFakeChain(5);
    const selection = new RunRangeSelection(chain);
    selection.select(runId(1), { extend: false });
    selection.select(runId(3), { extend: true });
    const pinnedGeneration = selection.generation;

    selection.jumpToLive();

    expect(selection.range).toEqual(range(5, 5));
    expect(selection.endsAtLatestRun).toBe(true);
    expect(selection.generation).not.toBe(pinnedGeneration);
  });

  describe('hand-off', () => {
    it('extends the opening range to the successor in the same generation', () => {
      const { chain, handOffTo } = createFakeChain(3);
      const selection = new RunRangeSelection(chain);
      const openingGeneration = selection.generation;

      handOffTo(runId(4));

      expect(selection.range).toEqual(range(3, 4));
      expect(selection.generation).toBe(openingGeneration);
    });

    it('leaves a pinned range where it is', () => {
      const { chain, handOffTo } = createFakeChain(5);
      const selection = new RunRangeSelection(chain);
      selection.select(runId(2), { extend: false });

      handOffTo(runId(6));

      expect(selection.range).toEqual(range(2, 2));
      expect(selection.endsAtLatestRun).toBe(false);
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
      const { chain, handOffTo } = createFakeChain(3);
      const selection = new RunRangeSelection(chain);
      selection.select(runId(1), { extend: true });

      selection.dispose();
      handOffTo(runId(4));

      expect(selection.range).toEqual(range(1, 3));
    });
  });
});
