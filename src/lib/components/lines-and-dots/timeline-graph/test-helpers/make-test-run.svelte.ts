import { createGroupedEventBuffer } from '$lib/services/grouped-event-buffer';
import { EventBufferView } from '$lib/services/grouped-event-buffer.svelte';
import {
  makeActivityGroup,
  makeActivityScheduled,
  makeTimerGroup,
  makeTimerStarted,
  makeWorkflowStarted,
  makeWorkflowTaskGroup,
} from '$lib/services/test-helpers/synthetic-events';
import type { HistoryEvent } from '$lib/types/events';
import type { WorkflowExecution } from '$lib/types/workflows';

import type { TimelineRun, TimelineRunStatus } from '../timeline-run';

/** Groups 5 (activity) and 8 (timer), both closed. */
export const closedRunEvents = (): HistoryEvent[] => [
  makeWorkflowStarted(1),
  ...makeWorkflowTaskGroup(2),
  ...makeActivityGroup(5),
  ...makeTimerGroup(8),
];

/** Groups 5 (activity, no pending metadata), 6 (timer) and 8 (open timer). */
export const openRunEvents = (): HistoryEvent[] => [
  makeWorkflowStarted(1),
  ...makeWorkflowTaskGroup(2),
  makeActivityScheduled(5),
  ...makeTimerGroup(6),
  makeTimerStarted(8),
];

/**
 * A TimelineRun over a real GroupedEventBuffer. Call `dispose` after the test.
 */
export function makeTestRun(
  runId: string,
  events: HistoryEvent[],
  initialStatus: TimelineRunStatus = { kind: 'loaded' },
) {
  const buffer = createGroupedEventBuffer();
  buffer.reset(events.length);
  for (const event of events) {
    buffer.ingestHistoryEvent(event);
  }
  const history = new EventBufferView(buffer);

  let status = $state.raw(initialStatus);
  let resumeCount = 0;
  const workflow = { id: 'workflow', runId } as unknown as WorkflowExecution;
  const identity = { namespace: 'default', workflowId: 'workflow', runId };

  const run: TimelineRun = {
    runId,
    workflow,
    identity,
    boundaryMarker: null,
    get status() {
      return status;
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
    resume: () => {
      resumeCount++;
    },
  };

  return {
    run,
    buffer,
    setStatus: (next: TimelineRunStatus) => {
      status = next;
    },
    get resumeCount() {
      return resumeCount;
    },
    dispose: () => history.dispose(),
  };
}
