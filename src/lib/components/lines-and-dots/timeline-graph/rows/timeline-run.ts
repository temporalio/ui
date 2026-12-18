import type { EventGroup } from '$lib/models/event-groups/event-groups';
import type { EventGroupKey } from '$lib/models/event-history/event-group-markers';
import type { TimelineEventGroup } from '$lib/models/event-history/timeline-event-groups';
import {
  type EventGroupMatcher,
  type EventGroupOption,
  type LazyGroup,
  materializeGroup,
} from '$lib/services/grouped-event-buffer';
import type { WorkflowHistoryController } from '$lib/services/workflow-history-controller.svelte';
import type { WorkflowEvent } from '$lib/types/events';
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

export interface TimelineRun {
  readonly runId: string;
  readonly workflow: WorkflowExecution;
  readonly identity: WorkflowExecutionIdentity;
  readonly status: TimelineRunStatus;
  readonly lazyGroups: LazyGroup[];
  readonly latestEventTimeMs: number | undefined;
  readonly firstEventTime: WorkflowEvent['eventTime'] | undefined;
  readonly workflowTaskFailedEvent: WorkflowEvent | undefined;
  readonly timelineEventGroups: TimelineEventGroup<LazyGroup>[];
  readonly eventGroupOptions: EventGroupOption[];
  readonly hasUserDefinedEventGroups: boolean;
  eventGroupMatcher(
    keys: readonly EventGroupKey[],
  ): EventGroupMatcher | undefined;
  materializeGroup(group: LazyGroup): EventGroup;
  resume(): void;
}

const NO_LAZY_GROUPS: LazyGroup[] = [];
const NO_TIMELINE_EVENT_GROUPS: TimelineEventGroup<LazyGroup>[] = [];
const NO_EVENT_GROUP_OPTIONS: EventGroupOption[] = [];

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
  const historyOf = () => getController()?.history;
  return {
    runId: identity.runId,
    identity,
    get workflow() {
      return getWorkflow();
    },
    get status() {
      return controllerStatus(getController(), getWorkflow(), getLoadError);
    },
    get lazyGroups() {
      return historyOf()?.lazyGroupsWithoutWorkflowTasks ?? NO_LAZY_GROUPS;
    },
    get latestEventTimeMs() {
      return historyOf()?.latestEventTimeMs;
    },
    get firstEventTime() {
      return historyOf()?.events[0]?.eventTime;
    },
    get workflowTaskFailedEvent() {
      return historyOf()?.workflowTaskFailedEvent;
    },
    get timelineEventGroups() {
      return historyOf()?.timelineEventGroups ?? NO_TIMELINE_EVENT_GROUPS;
    },
    get eventGroupOptions() {
      return historyOf()?.eventGroupOptions ?? NO_EVENT_GROUP_OPTIONS;
    },
    get hasUserDefinedEventGroups() {
      return historyOf()?.hasUserDefinedEventGroups ?? false;
    },
    eventGroupMatcher: (keys) => historyOf()?.eventGroupMatcher(keys),
    materializeGroup: (group) =>
      historyOf()?.materializeGroup(group) ?? materializeGroup(group),
    resume: () => getController()?.resume(),
  };
}

export function createLoadedTimelineRun({
  workflow,
  identity,
  groups,
  events,
  latestEventTimeMs,
}: {
  workflow: WorkflowExecution;
  identity: WorkflowExecutionIdentity;
  groups: EventGroup[];
  events: WorkflowEvent[];
  latestEventTimeMs: number | undefined;
}): TimelineRun {
  return {
    runId: identity.runId,
    workflow,
    identity,
    status: { kind: 'loaded' },
    lazyGroups: groups,
    latestEventTimeMs,
    firstEventTime: events[0]?.eventTime,
    workflowTaskFailedEvent: undefined,
    timelineEventGroups: [],
    eventGroupOptions: [],
    hasUserDefinedEventGroups: false,
    eventGroupMatcher: () => undefined,
    materializeGroup: (group) => group as EventGroup,
    resume: () => {},
  };
}

export const isRunLoaded = (run: TimelineRun): boolean =>
  run.status.kind === 'loaded';

export const descMinIdOf = (status: TimelineRunStatus): number =>
  status.kind === 'loaded' ? 0 : status.descMinId;
