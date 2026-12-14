import {
  createControllerTimelineRun,
  type RunBoundaryMarker,
  type TimelineRun,
} from '$lib/components/lines-and-dots/timeline-graph';
import { translate } from '$lib/i18n/translate';
import { countRunGroups } from '$lib/models/event-history/run-counts';
import type { WorkflowHistoryController } from '$lib/services/workflow-history-controller.svelte';
import type { HistoryEvent } from '$lib/types/events';
import type { WorkflowExecution } from '$lib/types/workflows';
import { isNotFound } from '$lib/utilities/handle-error';
import { toError } from '$lib/utilities/to-error';

import { LoadQueue } from './load-queue';
import {
  TRANSITION_ICONS,
  TRANSITION_LABELS,
  transitionOf,
} from './run-strip/transitions';
import type {
  CardLoad,
  ChainError,
  ChainRun,
  RunCardSummary,
  RunLookup,
} from './types';

import type { ChainContext } from './chain-context.svelte';
import type { RunCard, RunRecord } from './run-record.svelte';

const BACKGROUND_CARD_LOAD_CONCURRENCY = 1;
const FOREGROUND_CARD_LOAD_CONCURRENCY = 2;
const CLOSED_RUN_HISTORY_LIMIT = 10;

const summarizeHistory = (
  controller: WorkflowHistoryController,
): RunCardSummary => {
  const groups = controller.history.lazyGroupsWithoutWorkflowTasks;
  return {
    counts: countRunGroups(groups),
    barGroups: groups.map(({ category, isPending }) => ({
      category,
      isPending,
    })),
    closeEvent: controller.closeEvent,
    sdkInfo: controller.history.sdkInfo,
  };
};

/**
 * `CardLoader.timelineRunOf` only hands out a Run's `TimelineRun` once the
 * Run is stored, and a stored Run is never cleared.
 */
const workflowOf = (record: RunRecord): WorkflowExecution => {
  if (!record.run) {
    throw new Error(`Run ${record.runId} was read before it was stored.`);
  }
  return record.run.workflow;
};

const boundaryMarkerOf = (run: ChainRun | null): RunBoundaryMarker | null => {
  const transition = run ? transitionOf(run) : null;
  if (!transition) {
    return null;
  }
  return {
    kind: transition,
    icon: TRANSITION_ICONS[transition],
    label: translate(TRANSITION_LABELS[transition]),
  };
};

/**
 * Loads each Run card's history through its own controller. The Latest Run
 * loads at once, outside both queues. The other Runs of the Run range (the
 * foreground, or only the Latest Run until a range is given) load newest
 * first through the foreground queue. Every other card waits in a background
 * queue that stays held until each foreground Run has something to show.
 *
 * Runs in the range and the Latest Run keep their history. Of the other
 * closed Runs, only the `CLOSED_RUN_HISTORY_LIMIT` most recently in the range,
 * or else those nearest the Latest Run, keep it. The rest keep a summary and
 * load their history again when they enter the range.
 */
export class CardLoader {
  readonly controllers = this._createRunLookup((card) => card.controller);
  readonly cardLoads = this._createRunLookup((card) => card.loadState);
  readonly summaries = this._createRunLookup((card) => card.summary);

  private _latestRunId: string | null = null;
  private _rangeRunIds: readonly string[] = [];
  private _recentlyUsedRunIds: string[] = [];
  private readonly _foregroundQueue = new LoadQueue({
    concurrency: FOREGROUND_CARD_LOAD_CONCURRENCY,
    start: (runId) => this._loadCard(runId),
  });
  private readonly _backgroundQueue = new LoadQueue({
    concurrency: BACKGROUND_CARD_LOAD_CONCURRENCY,
    start: (runId) => this._loadCard(runId),
  });

  constructor(
    private readonly _context: ChainContext,
    private readonly _onClose: (
      runId: string,
      closeEvent: HistoryEvent,
    ) => void,
  ) {
    this._foregroundQueue.release();
  }

  private get _foregroundRunIds(): readonly string[] {
    if (this._rangeRunIds.length > 0) {
      return this._rangeRunIds;
    }
    return this._latestRunId ? [this._latestRunId] : [];
  }

  private _isInRange(runId: string): boolean {
    return this._rangeRunIds.includes(runId);
  }

  cardLoadOf(runId: string): CardLoad {
    return this.cardLoads.get(runId) ?? { status: 'queued' };
  }

  closeEventOf(runId: string): HistoryEvent | null | undefined {
    const card = this._context.records.get(runId)?.card;
    return card?.controller?.closeEvent ?? card?.summary?.closeEvent;
  }

  /**
   * Created with the card's controller and dropped when its history is
   * released, so a Run loaded again gets a new one.
   */
  timelineRunOf(runId: string): TimelineRun | undefined {
    const record = this._context.records.get(runId);
    if (!record?.run) {
      return undefined;
    }
    return record.card.timelineRun;
  }

  sdkInfoOf(runId: string): RunCardSummary['sdkInfo'] | undefined {
    const card = this._context.records.get(runId)?.card;
    return card?.controller?.history.sdkInfo ?? card?.summary?.sdkInfo;
  }

  latestRunChanged(runId: string): void {
    const previousLatestRunId = this._latestRunId;
    this._latestRunId = runId;
    if (this.cardLoadOf(runId).status === 'queued') {
      this._startCardNow(runId);
    }
    this._holdBackgroundLoadsUntilForegroundShows();
    if (previousLatestRunId) {
      this._markUsed(previousLatestRunId);
    }
    this._releaseLeastRecentlyUsedHistories();
  }

  enqueue(runId: string): void {
    const card = this._context.records.recordFor(runId).card;
    if (card.loadState) {
      return;
    }
    card.loadState = { status: 'queued' };
    if (this._isInRange(runId)) {
      this._queueRangeLoads();
      return;
    }
    this._backgroundQueue.push(runId);
  }

  /** `runIds` is the Run range in chain order, oldest first. */
  prioritizeRange(runIds: readonly string[]): void {
    const previousRangeRunIds = this._rangeRunIds;
    this._rangeRunIds = [...runIds];
    for (const runId of this._foregroundQueue.pending) {
      if (!this._isInRange(runId)) {
        this._foregroundQueue.remove(runId);
        this._backgroundQueue.push(runId);
      }
    }
    this._queueRangeLoads();
    this._holdBackgroundLoadsUntilForegroundShows();
    for (const runId of previousRangeRunIds) {
      if (!this._isInRange(runId)) {
        this._markUsed(runId);
      }
    }
    this._releaseLeastRecentlyUsedHistories();
  }

  retryCard(runId: string): void {
    const card = this._context.records.get(runId)?.card;
    if (
      !card ||
      card.loadState?.status !== 'error' ||
      !card.loadState.retryable
    ) {
      return;
    }
    card.loadState = { status: 'queued' };
    if (runId === this._latestRunId) {
      this._startCardNow(runId);
      return;
    }
    if (this._isInRange(runId)) {
      this._foregroundQueue.prioritize(runId);
      return;
    }
    this._backgroundQueue.prioritize(runId);
  }

  updateWorkflow(runId: string, workflow: WorkflowExecution): void {
    this._context.records.get(runId)?.card.controller?.updateWorkflow(workflow);
  }

  dispose(): void {
    this._backgroundQueue.dispose();
    this._foregroundQueue.dispose();
    for (const record of this._context.records.values()) {
      record.card.controller?.dispose();
    }
  }

  private _createRunLookup<T>(
    read: (card: RunCard) => T | undefined,
  ): RunLookup<T> {
    const get = (runId: string): T | undefined => {
      const record = this._context.records.get(runId);
      return record ? read(record.card) : undefined;
    };
    return { get, has: (runId) => get(runId) !== undefined };
  }

  private _holdBackgroundLoadsUntilForegroundShows(): void {
    const foregroundRunIds = this._foregroundRunIds;
    if (
      foregroundRunIds.length > 0 &&
      foregroundRunIds.every((runId) => this._hasShownSomething(runId))
    ) {
      this._backgroundQueue.release();
      return;
    }
    this._backgroundQueue.hold();
  }

  private _hasShownSomething(runId: string): boolean {
    const card = this._context.records.get(runId)?.card;
    const status = card?.loadState?.status;
    return Boolean(
      card &&
      (card.firstEventSeen || status === 'loaded' || status === 'error'),
    );
  }

  /**
   * Queues the range's Runs that are waiting or were released, newest first,
   * ahead of any range Run already queued. The Latest Run starts on its own.
   */
  private _queueRangeLoads(): void {
    const waitingRunIds = this._rangeRunIds.filter(
      (runId) => runId !== this._latestRunId && this._needsLoad(runId),
    );
    this._foregroundQueue.hold();
    for (const runId of waitingRunIds) {
      this._backgroundQueue.remove(runId);
      this._foregroundQueue.prioritize(runId);
    }
    this._foregroundQueue.release();
  }

  private _needsLoad(runId: string): boolean {
    const card = this._context.records.get(runId)?.card;
    if (!card) {
      return false;
    }
    const isReleased = card.summary !== undefined && !card.controller;
    return card.loadState?.status === 'queued' || isReleased;
  }

  private _startCardNow(runId: string): void {
    this._backgroundQueue.remove(runId);
    this._foregroundQueue.remove(runId);
    void this._loadCard(runId);
  }

  private async _loadCard(runId: string): Promise<void> {
    if (this._context.disposed) {
      return;
    }
    const record = this._context.records.recordFor(runId);
    let historyStarted = record.card.controller !== undefined;
    const controller = this._controllerFor(record);
    record.card.loadState = { status: 'loading' };
    try {
      await this._context.retry(async () => {
        const run = record.run;
        if (!run) {
          throw new Error('Missing Run for this card.');
        }
        const loading = historyStarted
          ? controller.retry(run.workflow)
          : controller.load(run.workflow);
        historyStarted = true;
        await loading;
        if (controller.error) {
          throw controller.error;
        }
      });
    } catch (error) {
      if (this._context.disposed) {
        return;
      }
      record.card.loadState = {
        status: 'error',
        error: toError(error),
        retryable: !isNotFound(error),
      };
      this._holdBackgroundLoadsUntilForegroundShows();
      return;
    }
    if (this._context.disposed) {
      return;
    }
    record.card.loadState = { status: 'loaded' };
    this._holdBackgroundLoadsUntilForegroundShows();
    this._markLoaded(runId);
    this._releaseLeastRecentlyUsedHistories();
  }

  /**
   * Cards load from the Latest Run backwards, so a load counts as the least
   * recent use: otherwise the Runs nearest the Latest would be released
   * first. Being in the range or Latest is what makes a Run recently used.
   */
  private _markLoaded(runId: string): void {
    if (this._recentlyUsedRunIds.includes(runId)) {
      return;
    }
    this._recentlyUsedRunIds = [runId, ...this._recentlyUsedRunIds];
  }

  private _markUsed(runId: string): void {
    this._recentlyUsedRunIds = [
      ...this._recentlyUsedRunIds.filter((usedRunId) => usedRunId !== runId),
      runId,
    ];
  }

  private _releaseLeastRecentlyUsedHistories(): void {
    const releasable = this._recentlyUsedRunIds.filter((runId) =>
      this._canReleaseHistory(runId),
    );
    for (const runId of releasable.slice(0, -CLOSED_RUN_HISTORY_LIMIT)) {
      this._releaseHistory(runId);
    }
  }

  private _canReleaseHistory(runId: string): boolean {
    if (this._isInRange(runId) || runId === this._latestRunId) {
      return false;
    }
    const controller = this._context.records.get(runId)?.card.controller;
    return controller?.phase.kind === 'complete';
  }

  private _releaseHistory(runId: string): void {
    const card = this._context.records.recordFor(runId).card;
    const controller = card.controller;
    if (!controller) {
      return;
    }
    card.summary = summarizeHistory(controller);
    card.controller = undefined;
    card.timelineRun = undefined;
    controller.dispose();
    this._recentlyUsedRunIds = this._recentlyUsedRunIds.filter(
      (usedRunId) => usedRunId !== runId,
    );
  }

  private _controllerFor(record: RunRecord): WorkflowHistoryController {
    if (record.card.controller) {
      return record.card.controller;
    }
    const { runId } = record;
    const { namespace, workflowId } = this._context.identity;
    const controller = this._context.client.createController(
      { namespace, workflowId, runId },
      {
        onClose: (closeEvent) => this._onClose(runId, closeEvent),
        onFirstEvent: () => this._handleFirstEvent(runId),
        onLivePollError: (error) => this._handleLivePollError(runId, error),
      },
    );
    record.card.controller = controller;
    record.card.timelineRun = this._createTimelineRun(record, controller);
    return controller;
  }

  private _createTimelineRun(
    record: RunRecord,
    controller: WorkflowHistoryController,
  ): TimelineRun {
    return createControllerTimelineRun(controller, () => workflowOf(record), {
      getLoadError: () => {
        const loadState = record.card.loadState;
        return loadState?.status === 'error' ? loadState.error : undefined;
      },
      getBoundaryMarker: () => boundaryMarkerOf(record.run),
    });
  }

  private _handleFirstEvent(runId: string): void {
    if (this._context.disposed) {
      return;
    }
    this._context.records.recordFor(runId).card.firstEventSeen = true;
    this._holdBackgroundLoadsUntilForegroundShows();
  }

  private _handleLivePollError(runId: string, error: ChainError): void {
    const card = this._context.records.get(runId)?.card;
    if (this._context.disposed || card?.loadState?.status !== 'loaded') {
      return;
    }
    card.loadState = { status: 'error', error, retryable: !isNotFound(error) };
    this._holdBackgroundLoadsUntilForegroundShows();
  }
}
