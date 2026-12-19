import {
  extendRange,
  handOff,
  isSameRange,
  runIdsInRange,
  type RunRange,
  selectRun,
} from './run-range';
import type { ChainEvent, ChainRun, ChainStatus } from './types';

export type RunRangeSelectionChain = {
  readonly runs: readonly Pick<ChainRun, 'runId'>[];
  readonly latestRunId: string | null;
  readonly status: ChainStatus;
  prioritizeRange(runIds: readonly string[]): void;
  subscribe(listener: (event: ChainEvent) => void): () => void;
};

/**
 * Live at the Latest Run until a Run is selected. Construct it before the run
 * strip mounts, so a hand-off extends the range before the strip reads it.
 */
export class RunRangeSelection {
  private _selectedRange = $state<RunRange>();
  private _generation = $state(0);
  private readonly _unsubscribeFromHandOffs: () => void;

  constructor(private readonly _chain: RunRangeSelectionChain) {
    this._unsubscribeFromHandOffs = _chain.subscribe((event) => {
      if (event.type === 'handOff') {
        this._handOff(event.runId);
      }
    });
  }

  readonly range: RunRange | undefined = $derived.by(() => {
    if (this._selectedRange) {
      return this._selectedRange;
    }
    const { latestRunId } = this._chain;
    return latestRunId ? selectRun(latestRunId) : undefined;
  });

  readonly runIds: string[] = $derived.by(() =>
    this.range ? runIdsInRange(this.range, this._windowRunIds()) : [],
  );

  readonly endsAtLatestRun: boolean = $derived(
    this.range?.newestRunId === this._chain.latestRunId,
  );

  readonly isLive: boolean = $derived(
    this.endsAtLatestRun && this._chain.status !== 'closed',
  );

  /** Bumped when a new range is selected, not when one is extended. */
  get generation(): number {
    return this._generation;
  }

  select(runId: string, { extend }: { extend: boolean }): void {
    if (!extend) {
      this._selectNewRange(selectRun(runId));
      return;
    }
    if (!this.range) {
      return;
    }
    const nextRange = extendRange(this.range, this._windowRunIds(), runId);
    if (!isSameRange(this.range, nextRange)) {
      this._setRange(nextRange);
    }
  }

  jumpToLive(): void {
    const { latestRunId } = this._chain;
    if (!latestRunId) {
      return;
    }
    this._selectNewRange(selectRun(latestRunId));
  }

  dispose(): void {
    this._unsubscribeFromHandOffs();
  }

  private _windowRunIds(): string[] {
    return this._chain.runs.map((run) => run.runId);
  }

  private _setRange(nextRange: RunRange): void {
    this._selectedRange = nextRange;
    this._chain.prioritizeRange(runIdsInRange(nextRange, this._windowRunIds()));
  }

  private _selectNewRange(nextRange: RunRange): void {
    if (this.range && isSameRange(this.range, nextRange)) {
      return;
    }
    this._setRange(nextRange);
    this._generation += 1;
  }

  private _handOff(successorRunId: string): void {
    const nextRange = handOff(
      this._selectedRange,
      this._windowRunIds(),
      successorRunId,
    );
    if (nextRange && nextRange !== this._selectedRange) {
      this._setRange(nextRange);
    }
  }
}
