import type { TimelineRun } from '$lib/components/lines-and-dots/timeline-graph';
import type { WorkflowHistoryController } from '$lib/services/workflow-history-controller.svelte';

import type { CardLoad, ChainRun, RunCardSummary } from './types';

/**
 * A Run card's history controller, its timeline adapter, and load progress.
 * Owned by `CardLoader`.
 */
export class RunCard {
  controller = $state.raw<WorkflowHistoryController | undefined>();
  timelineRun = $state.raw<TimelineRun | undefined>();
  loadState = $state.raw<CardLoad | undefined>();
  summary = $state.raw<RunCardSummary | undefined>();
  firstEventSeen = false;
}

/** What `LatestRunFollower` remembers about a Run it followed. */
type RunFollow = { closeHandled: boolean };

/**
 * Everything the chain knows about one Run. `run` and `pendingFetch` are
 * shared; `card` and `follow` each belong to one part of the chain.
 */
export class RunRecord {
  run = $state.raw<ChainRun | null>(null);
  pendingFetch: Promise<ChainRun> | null = null;
  readonly card = new RunCard();
  readonly follow: RunFollow = { closeHandled: false };

  constructor(readonly runId: string) {}
}
