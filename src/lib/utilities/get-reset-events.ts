import type { WorkflowEvent } from '$lib/types/events';

import {
  isActivityTaskCanceledEvent,
  isActivityTaskCompletedEvent,
  isActivityTaskFailedEvent,
  isActivityTaskScheduledEvent,
  isActivityTaskStartedEvent,
  isActivityTaskTimedOutEvent,
  isResetEvent,
} from './is-event-type';

const workflowTaskPendingAfterEventTypes = [
  'WorkflowTaskScheduled',
  'WorkflowTaskStarted',
  'WorkflowTaskFailed',
  'WorkflowTaskTimedOut',
];

const activityResultEventTypes = [
  'ActivityTaskCompleted',
  'ActivityTaskFailed',
  'ActivityTaskTimedOut',
  'ActivityTaskCanceled',
];

const bufferedEventTypes = [
  'WorkflowExecutionSignaled',
  ...activityResultEventTypes,
  'TimerFired',
  'ChildWorkflowExecutionCompleted',
  'ChildWorkflowExecutionFailed',
  'ChildWorkflowExecutionTimedOut',
  'ChildWorkflowExecutionCanceled',
  'ChildWorkflowExecutionTerminated',
];

const activityScheduledEventId = (
  event: WorkflowEvent,
): string | undefined => {
  if (isActivityTaskStartedEvent(event)) {
    return event.activityTaskStartedEventAttributes?.scheduledEventId;
  }
  if (isActivityTaskCompletedEvent(event)) {
    return event.activityTaskCompletedEventAttributes?.scheduledEventId;
  }
  if (isActivityTaskFailedEvent(event)) {
    return event.activityTaskFailedEventAttributes?.scheduledEventId;
  }
  if (isActivityTaskTimedOutEvent(event)) {
    return event.activityTaskTimedOutEventAttributes?.scheduledEventId;
  }
  if (isActivityTaskCanceledEvent(event)) {
    return event.activityTaskCanceledEventAttributes?.scheduledEventId;
  }
  return undefined;
};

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
 *
 * Two more shapes are decidable from loaded history and are not offered,
 * because resetting to them lands inside a batch:
 *
 * - Buffered events flushed with a failed or timed out workflow task. The
 *   server writes them in the same batch as the failure and the retry
 *   schedule, so a buffered-class event recorded after WorkflowTaskFailed or
 *   WorkflowTaskTimedOut and before the next WorkflowTaskScheduled is
 *   mid-batch. Events recorded after that schedule arrived later and stay
 *   offered.
 * - A transient ActivityTaskStarted. When the scheduled activity carries a
 *   retry policy, the server writes ActivityTaskStarted in the same batch as
 *   the activity result, immediately before it, so resetting to the started
 *   event lands inside that batch. The result ends the batch and stays
 *   offered. Without a retry policy the started event is its own batch and
 *   stays offered.
 *
 * Shapes that cannot be decided from loaded history (a gap in the loaded
 * events, or a scheduled event that is not loaded) keep the current
 * behavior: the point is offered and the server's batch-boundary error is
 * surfaced in the reset modal.
 */
export const getResetEvents = (events: WorkflowEvent[]): WorkflowEvent[] => {
  const resetEvents: WorkflowEvent[] = [];
  let workflowTaskPending: boolean | undefined = undefined;
  let inFailedTaskFlush = false;

  const activityHasRetryPolicy = new Map<string, boolean>();
  for (const event of events) {
    if (isActivityTaskScheduledEvent(event)) {
      activityHasRetryPolicy.set(
        event.id,
        Boolean(event.activityTaskScheduledEventAttributes?.retryPolicy),
      );
    }
  }

  for (const [index, event] of events.entries()) {
    if (!isImmediatelyAfter(event, events[index - 1])) {
      workflowTaskPending = event.id === '1' ? false : undefined;
      inFailedTaskFlush = false;
    }

    const nextEvent = events[index + 1];
    const scheduledEventId = activityScheduledEventId(event);
    const isTransientActivityStarted =
      event.eventType === 'ActivityTaskStarted' &&
      nextEvent !== undefined &&
      activityResultEventTypes.includes(nextEvent.eventType) &&
      Number(nextEvent.id) === Number(event.id) + 1 &&
      scheduledEventId !== undefined &&
      scheduledEventId === activityScheduledEventId(nextEvent) &&
      activityHasRetryPolicy.get(scheduledEventId) === true;

    const isBufferedInFailedTaskFlush =
      inFailedTaskFlush && bufferedEventTypes.includes(event.eventType);

    const isResetPoint =
      !isTransientActivityStarted &&
      !isBufferedInFailedTaskFlush &&
      event.eventType !== 'WorkflowTaskScheduled' &&
      (workflowTaskPending ?? isResetEvent(event));
    if (isResetPoint) {
      resetEvents.push(event);
    }

    if (event.eventType === 'WorkflowTaskCompleted') {
      workflowTaskPending = false;
      inFailedTaskFlush = false;
      continue;
    }
    if (
      event.eventType === 'WorkflowTaskFailed' ||
      event.eventType === 'WorkflowTaskTimedOut'
    ) {
      inFailedTaskFlush = true;
    } else if (
      event.eventType === 'WorkflowTaskScheduled' ||
      event.eventType === 'WorkflowTaskStarted'
    ) {
      inFailedTaskFlush = false;
    }
    if (workflowTaskPendingAfterEventTypes.includes(event.eventType)) {
      workflowTaskPending = true;
    }
  }

  return resetEvents;
};
