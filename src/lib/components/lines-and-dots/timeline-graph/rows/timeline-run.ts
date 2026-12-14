import type { IconComponent } from '$lib/io/icon';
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
 * - `loading`: pages are still arriving.
 * - `partial`: loading stopped before the history was all there (not started
 *   yet, or failed). `error` is set once the load has failed for good.
 * - `loaded`: all history so far is loaded. An open Run may still get events.
 *
 * `descMinId` is the lowest event ID the descending cursor has reached, 0
 * until its first page arrives.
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

/** What the axis shows where a Run starts. `kind` identifies it to tests. */
export interface RunBoundaryMarker {
  kind: string;
  icon: IconComponent;
  label: string;
}

/** What the timeline needs from one Run, wherever its events come from. */
export interface TimelineRun {
  readonly runId: string;
  readonly workflow: WorkflowExecution;
  readonly identity: WorkflowExecutionIdentity;
  readonly boundaryMarker: RunBoundaryMarker | null;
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
  getBoundaryMarker?: () => RunBoundaryMarker | null;
}

/**
 * Create once per controller and keep it: the source caches each Run's rows
 * against this object, so a new one throws those caches away.
 *
 * `getLoadError` reports a load that has failed for good. The controller's own
 * error isn't enough: it is also set between retries.
 */
export function createControllerTimelineRun(
  controller: WorkflowHistoryController,
  getWorkflow: () => WorkflowExecution,
  {
    getLoadError = () => undefined,
    getBoundaryMarker = () => null,
  }: ControllerTimelineRunOptions = {},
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
    get boundaryMarker() {
      return getBoundaryMarker();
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
    boundaryMarker: null,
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
