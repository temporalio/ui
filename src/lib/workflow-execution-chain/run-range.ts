/**
 * The Runs the chain page's timeline shows together, from `oldestRunId` to
 * `newestRunId` inclusive, both in the window. Every transition takes the
 * window's Run IDs in chain order, oldest first.
 */
export type RunRange = { oldestRunId: string; newestRunId: string };

/** A Live range keeps at most 10 closed Runs plus the Latest Run. */
export const LIVE_RANGE_RUN_LIMIT = 11;

export const selectRun = (runId: string): RunRange => ({
  oldestRunId: runId,
  newestRunId: runId,
});

export const jumpToLive = (latestRunId: string): RunRange =>
  selectRun(latestRunId);

export const isSameRange = (first: RunRange, second: RunRange): boolean =>
  first.oldestRunId === second.oldestRunId &&
  first.newestRunId === second.newestRunId;

export const endsAtLatestRun = (
  range: RunRange,
  latestRunId: string | null,
): boolean => range.newestRunId === latestRunId;

export const isLiveRange = (
  range: RunRange,
  latestRunId: string | null,
  chainOpen: boolean,
): boolean => chainOpen && endsAtLatestRun(range, latestRunId);

export function runIdsInRange(
  range: RunRange,
  runIds: readonly string[],
): string[] {
  const oldestIndex = runIds.indexOf(range.oldestRunId);
  const newestIndex = runIds.indexOf(range.newestRunId);
  if (oldestIndex === -1 || newestIndex === -1) {
    return [];
  }
  return runIds.slice(oldestIndex, newestIndex + 1);
}

/**
 * Moves the end nearest `runId`, counted in Runs: outward to extend the
 * range, inward to shrink it. A tie moves the oldest end, so it never ends a
 * Live range.
 */
export function extendRange(
  range: RunRange,
  runIds: readonly string[],
  runId: string,
): RunRange {
  const oldestIndex = runIds.indexOf(range.oldestRunId);
  const newestIndex = runIds.indexOf(range.newestRunId);
  const clickedIndex = runIds.indexOf(runId);
  if (oldestIndex === -1 || newestIndex === -1 || clickedIndex === -1) {
    return range;
  }
  if (clickedIndex > newestIndex) {
    return { ...range, newestRunId: runId };
  }
  const distanceToOldest = Math.abs(clickedIndex - oldestIndex);
  const distanceToNewest = newestIndex - clickedIndex;
  if (distanceToOldest <= distanceToNewest) {
    return { ...range, oldestRunId: runId };
  }
  return { ...range, newestRunId: runId };
}

/** `null` at the window's oldest Run: load older Runs first. */
export function selectPreviousRun(
  range: RunRange,
  runIds: readonly string[],
): RunRange | null {
  const previousRunId = runBefore(range, runIds);
  return previousRunId ? selectRun(previousRunId) : null;
}

/** `null` at the window's oldest Run: load older Runs first. */
export function extendToPreviousRun(
  range: RunRange,
  runIds: readonly string[],
): RunRange | null {
  const previousRunId = runBefore(range, runIds);
  return previousRunId ? { ...range, oldestRunId: previousRunId } : null;
}

/**
 * A Live range extends its newest end to the successor, and slides its oldest
 * end forward by one when that would take it past `LIVE_RANGE_RUN_LIMIT`. A
 * pinned range stays as it is. `runIds` already includes the successor.
 *
 * No range yet means the page's opening one: Live, of one, at the Run the
 * successor follows.
 */
export function handOff(
  range: RunRange | undefined,
  runIds: readonly string[],
  successorRunId: string,
): RunRange | undefined {
  const successorIndex = runIds.indexOf(successorRunId);
  const predecessorRunId =
    successorIndex > 0 ? runIds[successorIndex - 1] : undefined;
  const openingRange = predecessorRunId ? selectRun(predecessorRunId) : null;
  const liveRange = range ?? openingRange;
  if (!liveRange || liveRange.newestRunId !== predecessorRunId) {
    return range;
  }
  const oldestIndex = runIds.indexOf(liveRange.oldestRunId);
  const runCount = successorIndex - oldestIndex + 1;
  const oldestRunId =
    runCount > LIVE_RANGE_RUN_LIMIT
      ? runIds[oldestIndex + 1]
      : liveRange.oldestRunId;
  return { oldestRunId, newestRunId: successorRunId };
}

function runBefore(
  range: RunRange,
  runIds: readonly string[],
): string | undefined {
  const oldestIndex = runIds.indexOf(range.oldestRunId);
  return oldestIndex > 0 ? runIds[oldestIndex - 1] : undefined;
}
