import type { WorkflowEvent } from '$lib/types/events';

import { isResetEvent } from './is-event-type';

const workflowTaskPendingAfterEventTypes = [
  'WorkflowTaskScheduled',
  'WorkflowTaskStarted',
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
 * The server accepts an event as a reset point when a workflow task is pending
 * after the event before it. A failed or timed out task stays pending because
 * the server retries it, so only WorkflowTaskCompleted ends it.
 * WorkflowTaskScheduled is never offered: a retried task's WorkflowTaskScheduled
 * is written in the same batch as the event before it, and the server can only
 * reset to the end of a batch.
 */
export const getResetEvents = (events: WorkflowEvent[]): WorkflowEvent[] => {
  const resetEvents: WorkflowEvent[] = [];
  let workflowTaskPending: boolean | undefined = undefined;

  for (const [index, event] of events.entries()) {
    if (!isImmediatelyAfter(event, events[index - 1])) {
      workflowTaskPending = event.id === '1' ? false : undefined;
    }

    const isResetPoint =
      event.eventType !== 'WorkflowTaskScheduled' &&
      (workflowTaskPending ?? isResetEvent(event));
    if (isResetPoint) {
      resetEvents.push(event);
    }

    if (event.eventType === 'WorkflowTaskCompleted') {
      workflowTaskPending = false;
      continue;
    }
    if (workflowTaskPendingAfterEventTypes.includes(event.eventType)) {
      workflowTaskPending = true;
    }
  }

  return resetEvents;
};
