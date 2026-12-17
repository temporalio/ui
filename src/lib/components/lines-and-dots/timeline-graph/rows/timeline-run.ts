import type { EventGroup } from '$lib/models/event-groups/event-groups';
import type { EventGroupKey } from '$lib/models/event-history/event-group-markers';
import type { TimelineEventGroup } from '$lib/models/event-history/timeline-event-groups';
import type {
  EventGroupMatcher,
  EventGroupOption,
  LazyGroup,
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

function controllerStatus(
  controller: WorkflowHistoryController,
  getLoadError: () => Error | NetworkError | undefined,
): TimelineRunStatus {
  if (controller.fetchComplete) {
    return { kind: 'loaded' };
  }
  const { descMinId, totalExpectedEvents } = controller;
  if (controller.loading) {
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
  getLoadError?: () => Error | NetworkError | undefined;
}

/**
 * Create once per controller: rows are cached against the returned object.
 * `getLoadError` reports a load that failed for good; the controller's own
 * error is also set between retries.
 */
export function createControllerTimelineRun(
  controller: WorkflowHistoryController,
  getWorkflow: () => WorkflowExecution,
  { getLoadError = () => undefined }: ControllerTimelineRunOptions = {},
): TimelineRun {
  const { history } = controller;
  return {
    get runId() {
      return controller.workflowExecutionIdentity.runId;
    },
    get workflow() {
      return getWorkflow();
    },
    get identity() {
      return controller.workflowExecutionIdentity;
    },
    get status() {
      return controllerStatus(controller, getLoadError);
    },
    get lazyGroups() {
      return history.lazyGroupsWithoutWorkflowTasks;
    },
    get latestEventTimeMs() {
      return history.latestEventTimeMs;
    },
    get firstEventTime() {
      return history.events[0]?.eventTime;
    },
    get workflowTaskFailedEvent() {
      return history.workflowTaskFailedEvent;
    },
    get timelineEventGroups() {
      return history.timelineEventGroups;
    },
    get eventGroupOptions() {
      return history.eventGroupOptions;
    },
    get hasUserDefinedEventGroups() {
      return history.hasUserDefinedEventGroups;
    },
    eventGroupMatcher: (keys) => history.eventGroupMatcher(keys),
    materializeGroup: (group) => history.materializeGroup(group),
    resume: () => controller.resume(),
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
