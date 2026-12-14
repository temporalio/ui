import { untrack } from 'svelte';

import {
  createControllerTimelineRun,
  type RunBoundaryMarker,
  type TimelineRun,
} from '$lib/components/lines-and-dots/timeline-graph';
import { translate } from '$lib/i18n/translate';
import type { WorkflowHistoryController } from '$lib/services/workflow-history-controller.svelte';
import type { WorkflowExecution } from '$lib/types/workflows';

import {
  TRANSITION_ICONS,
  TRANSITION_LABELS,
  transitionOf,
} from './run-strip/transitions';
import type { ChainRun } from './types';

import type { CardLoader } from './card-loader.svelte';
import type { ChainContext } from './chain-context.svelte';

/**
 * One `TimelineRun` per card controller, kept for as long as the controller:
 * the timeline caches each Run's rows against it. A Run whose history was
 * released gets a new one when its history loads again.
 */
export class ChainTimelineRuns {
  private readonly _timelineRunsByController = new WeakMap<
    WorkflowHistoryController,
    TimelineRun
  >();

  constructor(
    private readonly _context: ChainContext,
    private readonly _cards: CardLoader,
  ) {}

  timelineRunOf(runId: string): TimelineRun | undefined {
    const controller = this._cards.controllers.get(runId);
    if (!controller) {
      return undefined;
    }
    const cached = this._timelineRunsByController.get(controller);
    if (cached) {
      return cached;
    }
    const workflow = this._runOf(runId)?.workflow;
    if (!workflow) {
      return undefined;
    }
    const timelineRun = untrack(() =>
      this._createTimelineRun(controller, workflow),
    );
    this._timelineRunsByController.set(controller, timelineRun);
    return timelineRun;
  }

  private _runOf(runId: string): ChainRun | undefined {
    return this._context.records.get(runId)?.run ?? undefined;
  }

  private _createTimelineRun(
    controller: WorkflowHistoryController,
    initialWorkflow: WorkflowExecution,
  ): TimelineRun {
    const { runId } = controller.workflowExecutionIdentity;
    return createControllerTimelineRun(
      controller,
      () => this._runOf(runId)?.workflow ?? initialWorkflow,
      {
        getLoadError: () => {
          const cardLoad = this._cards.cardLoads.get(runId);
          return cardLoad?.status === 'error' ? cardLoad.error : undefined;
        },
        getBoundaryMarker: () => this._boundaryMarkerOf(runId),
      },
    );
  }

  private _boundaryMarkerOf(runId: string): RunBoundaryMarker | null {
    const run = this._runOf(runId);
    const transition = run ? transitionOf(run) : null;
    if (!transition) {
      return null;
    }
    return {
      kind: transition,
      icon: TRANSITION_ICONS[transition],
      label: translate(TRANSITION_LABELS[transition]),
    };
  }
}
