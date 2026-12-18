import {
  createGroupedEventBuffer,
  materializeGroup,
} from '$lib/services/grouped-event-buffer';
import { EventBufferView } from '$lib/services/grouped-event-buffer.svelte';
import type { WorkflowHistoryController } from '$lib/services/workflow-history-controller.svelte';
import type { HistoryEvent } from '$lib/types/events';
import type { NetworkError } from '$lib/types/global';
import type {
  WorkflowExecution,
  WorkflowExecutionIdentity,
} from '$lib/types/workflows';

/**
 * `partial`: loading stopped early (not started, or failed); `error` is set
 * once it has failed for good. `descMinId` is 0 until the descending cursor's
 * first page arrives.
 */
export type TimelineRunStatus =
  | { kind: 'loading'; descMinId: number; totalExpectedEvents: number }
  | {
      kind: 'partial';
      descMinId: number;
      totalExpectedEvents: number;
      error?: Error | NetworkError;
    }
  | { kind: 'loaded' };

/** The parts of a Run's event history the timeline reads. */
export type TimelineHistory = Pick<
  EventBufferView,
  | 'lazyGroupsWithoutWorkflowTasks'
  | 'latestEventTimeMs'
  | 'events'
  | 'workflowTaskFailedEvent'
  | 'timelineEventGroups'
  | 'eventGroupOptions'
  | 'hasUserDefinedEventGroups'
  | 'eventGroupMatcher'
  | 'materializeGroup'
>;

export interface TimelineRun {
  readonly runId: string;
  readonly workflow: WorkflowExecution;
  readonly identity: WorkflowExecutionIdentity;
  readonly status: TimelineRunStatus;
  readonly history: TimelineHistory;
  resume(): void;
}

// Shared so a Run without history keeps the same array identities.
const EMPTY_HISTORY: TimelineHistory = Object.freeze({
  lazyGroupsWithoutWorkflowTasks: [],
  latestEventTimeMs: undefined,
  events: [],
  workflowTaskFailedEvent: undefined,
  timelineEventGroups: [],
  eventGroupOptions: [],
  hasUserDefinedEventGroups: false,
  eventGroupMatcher: () => undefined,
  materializeGroup,
});

function controllerStatus(
  controller: WorkflowHistoryController | undefined,
  workflow: WorkflowExecution,
  getLoadError: () => Error | NetworkError | undefined,
): TimelineRunStatus {
  if (controller?.fetchComplete) {
    return { kind: 'loaded' };
  }
  const descMinId = controller?.descMinId ?? 0;
  const totalExpectedEvents =
    controller?.totalExpectedEvents || Number(workflow.historyEvents) || 0;
  if (!controller || controller.loading) {
    return { kind: 'loading', descMinId, totalExpectedEvents };
  }
  return {
    kind: 'partial',
    descMinId,
    totalExpectedEvents,
    error: getLoadError(),
  };
}

interface ControllerTimelineRunOptions {
  identity: WorkflowExecutionIdentity;
  getController: () => WorkflowHistoryController | undefined;
  getWorkflow: () => WorkflowExecution;
  getLoadError?: () => Error | NetworkError | undefined;
}

/**
 * Reads whichever controller `getController` returns. Without one, the Run is
 * loading and has no history yet. `getLoadError` reports a load that failed
 * for good; the controller's own error is also set between retries.
 */
export function createControllerTimelineRun({
  identity,
  getController,
  getWorkflow,
  getLoadError = () => undefined,
}: ControllerTimelineRunOptions): TimelineRun {
  return {
    runId: identity.runId,
    identity,
    get workflow() {
      return getWorkflow();
    },
    get status() {
      return controllerStatus(getController(), getWorkflow(), getLoadError);
    },
    get history() {
      return getController()?.history ?? EMPTY_HISTORY;
    },
    resume: () => getController()?.resume(),
  };
}

/** A Run whose history is fetched in full, with nothing left to load. */
export function createLoadedTimelineRun({
  workflow,
  identity,
  events,
}: {
  workflow: WorkflowExecution;
  identity: WorkflowExecutionIdentity;
  events: HistoryEvent[];
}): TimelineRun {
  const buffer = createGroupedEventBuffer();
  buffer.reset(events.length);
  for (const event of events) {
    buffer.ingestHistoryEvent(event);
  }
  buffer.setPendingMetadata(
    workflow.pendingActivities ?? [],
    workflow.pendingNexusOperations ?? [],
  );
  return {
    runId: identity.runId,
    workflow,
    identity,
    status: { kind: 'loaded' },
    history: new EventBufferView(buffer),
    resume: () => {},
  };
}

export const isRunLoaded = (run: TimelineRun): boolean =>
  run.status.kind === 'loaded';

export const descMinIdOf = (status: TimelineRunStatus): number =>
  status.kind === 'loaded' ? 0 : status.descMinId;
