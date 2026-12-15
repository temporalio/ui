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

const isWrittenWithPreviousEvent = (
  event: WorkflowEvent,
  previousEvent: WorkflowEvent | undefined,
): boolean => {
  if (event.eventType === 'WorkflowTaskScheduled') {
    return true;
  }
  return (
    previousEvent?.eventType === 'ActivityTaskStarted' &&
    isImmediatelyAfter(event, previousEvent)
  );
};

/**
 * The server accepts an event as a reset point when a workflow task is pending
 * after the event before it. A failed or timed out task stays pending because
 * the server retries it, so only WorkflowTaskCompleted ends it.
 * The server can also only reset to an event whose previous event ends a
 * history batch. A retried task's WorkflowTaskScheduled, and an activity's
 * result after its ActivityTaskStarted, share a batch with the event before
 * them, so they are never offered.
 */
export const getResetEvents = (events: WorkflowEvent[]): WorkflowEvent[] => {
  const resetEvents: WorkflowEvent[] = [];
  let workflowTaskPending: boolean | undefined = undefined;

  for (const [index, event] of events.entries()) {
    const previousEvent = events[index - 1];
    if (!isImmediatelyAfter(event, previousEvent)) {
      workflowTaskPending = event.id === '1' ? false : undefined;
    }

    const isResetPoint =
      !isWrittenWithPreviousEvent(event, previousEvent) &&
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
