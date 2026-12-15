import type { WorkflowEvent } from '$lib/types/events';

import { isResetEvent } from './is-event-type';

const workflowTaskClosedEventTypes = [
  'WorkflowTaskCompleted',
  'WorkflowTaskFailed',
  'WorkflowTaskTimedOut',
];

const isImmediatelyAfter = (
  event: WorkflowEvent,
  previousEvent: WorkflowEvent | undefined,
): boolean => {
  if (!previousEvent) {
    return false;
  }
  return Number(event.id) === Number(previousEvent.id) + 1;
};

/**
 * The server accepts an event as a reset point when a workflow task is still
 * pending after the event before it. That includes workflow task events and
 * any signal or update recorded while a scheduled task waits for a worker.
 */
export const getResetEvents = (events: WorkflowEvent[]): WorkflowEvent[] => {
  const resetEvents: WorkflowEvent[] = [];
  let workflowTaskPending: boolean | undefined = undefined;

  for (const [index, event] of events.entries()) {
    if (!isImmediatelyAfter(event, events[index - 1])) {
      workflowTaskPending = event.id === '1' ? false : undefined;
    }

    const isResetPoint = workflowTaskPending ?? isResetEvent(event);
    if (isResetPoint) {
      resetEvents.push(event);
    }

    if (event.eventType === 'WorkflowTaskScheduled') {
      workflowTaskPending = true;
      continue;
    }
    if (workflowTaskClosedEventTypes.includes(event.eventType)) {
      workflowTaskPending = false;
    }
  }

  return resetEvents;
};
