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
import type {
  WorkflowExecution,
  WorkflowExecutionIdentity,
} from '$lib/types/workflows';

/**
 * - `loading`: pages are still arriving.
 * - `partial`: loading stopped before the history was all there (not started
 *   yet, or failed).
 * - `loaded`: all history so far is loaded. An open Run may still get events.
 *
 * `descMinId` is the lowest event ID the descending cursor has reached, 0
 * until its first page arrives.
 */
export type TimelineRunStatus =
  | { kind: 'loading'; descMinId: number; totalExpectedEvents: number }
  | { kind: 'partial'; descMinId: number; totalExpectedEvents: number }
  | { kind: 'loaded' };

/** What the timeline needs from one Run, wherever its events come from. */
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
  eventGroupMatcher(
    keys: readonly EventGroupKey[],
  ): EventGroupMatcher | undefined;
  materializeGroup(group: LazyGroup): EventGroup;
  resume(): void;
}

function controllerStatus(
  controller: WorkflowHistoryController,
): TimelineRunStatus {
  if (controller.fetchComplete) {
    return { kind: 'loaded' };
  }
  return {
    kind: controller.loading ? 'loading' : 'partial',
    descMinId: controller.descMinId,
    totalExpectedEvents: controller.totalExpectedEvents,
  };
}

/**
 * Create once per controller and keep it: the source caches each Run's rows
 * against this object, so a new one throws those caches away.
 */
export function createControllerTimelineRun(
  controller: WorkflowHistoryController,
  getWorkflow: () => WorkflowExecution,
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
      return controllerStatus(controller);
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
    eventGroupMatcher: (keys) => history.eventGroupMatcher(keys),
    materializeGroup: (group) => history.materializeGroup(group),
    resume: () => controller.resume(),
  };
}

/** A Run whose events were fetched all at once and never change. */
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
    eventGroupMatcher: () => undefined,
    materializeGroup: (group) => group as EventGroup,
    resume: () => {},
  };
}

export const isRunLoaded = (run: TimelineRun): boolean =>
  run.status.kind === 'loaded';

export const descMinIdOf = (status: TimelineRunStatus): number =>
  status.kind === 'loaded' ? 0 : status.descMinId;
