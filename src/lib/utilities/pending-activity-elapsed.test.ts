import { describe, expect, it } from 'vitest';

import { toEvent } from '$lib/models/event-history';
import { toWorkflowExecution } from '$lib/models/workflow-execution';
import type { HistoryEvent } from '$lib/types/events';
import type { WorkflowExecution } from '$lib/types/workflows';

import { getPendingActivityElapsed } from './pending-activity-elapsed';
import { getWorkflowCurrentTime } from './workflow-time-skipping';

const now = new Date('2026-10-25T12:00:00.000Z');
const hoursAgo = (hours: number) =>
  new Date(now.getTime() - hours * 3_600_000).toISOString();
const minutesAgo = (minutes: number) =>
  new Date(now.getTime() - minutes * 60_000).toISOString();

describe('getPendingActivityElapsed', () => {
  it('splits the current attempt elapsed from the total elapsed for a started activity', () => {
    const elapsed = getPendingActivityElapsed(
      {
        lastStartedTime: minutesAgo(30),
        lastAttemptCompleteTime: minutesAgo(45),
      },
      hoursAgo(2),
      now,
    );

    expect(elapsed.currentAttempt).toBe('30 minutes');
    expect(elapsed.total).toBe('2 hours');
  });

  it('reads the total from a real toEvent result', () => {
    const scheduledEvent = toEvent({
      eventId: '5',
      eventTime: hoursAgo(2),
      eventType: 'EVENT_TYPE_ACTIVITY_TASK_SCHEDULED',
      activityTaskScheduledEventAttributes: { activityId: '1' },
    } as unknown as HistoryEvent);

    // `timestamp` is a display string; only the raw `eventTime` parses.
    expect(scheduledEvent.timestamp).not.toBe(scheduledEvent.eventTime);

    const elapsed = getPendingActivityElapsed(
      {
        lastStartedTime: minutesAgo(30),
        lastAttemptCompleteTime: minutesAgo(45),
      },
      scheduledEvent.eventTime,
      now,
    );

    expect(elapsed.currentAttempt).toBe('30 minutes');
    expect(elapsed.total).toBe('2 hours');
  });

  it('measures a waiting attempt from when the previous attempt completed', () => {
    const elapsed = getPendingActivityElapsed(
      {
        lastStartedTime: hoursAgo(1),
        lastAttemptCompleteTime: minutesAgo(10),
      },
      hoursAgo(2),
      now,
    );

    expect(elapsed.currentAttempt).toBe('10 minutes');
    expect(elapsed.total).toBe('2 hours');
  });

  it('measures a running attempt from its start even in a state like PauseRequested', () => {
    // No state is consulted: a start later than the last completion is a
    // running attempt, so PauseRequested and CancelRequested are covered too.
    const elapsed = getPendingActivityElapsed(
      {
        lastStartedTime: minutesAgo(15),
        lastAttemptCompleteTime: minutesAgo(45),
      },
      hoursAgo(2),
      now,
    );

    expect(elapsed.currentAttempt).toBe('15 minutes');
  });

  it('falls back to the first scheduled time for a first attempt that has not started', () => {
    const elapsed = getPendingActivityElapsed(
      { lastStartedTime: null, lastAttemptCompleteTime: null },
      minutesAgo(5),
      now,
    );

    expect(elapsed.currentAttempt).toBe('5 minutes');
    expect(elapsed.total).toBe('5 minutes');
  });

  it('leaves the total empty when the scheduled event is unavailable', () => {
    const elapsed = getPendingActivityElapsed(
      { lastStartedTime: minutesAgo(20), lastAttemptCompleteTime: null },
      undefined,
      now,
    );

    expect(elapsed.currentAttempt).toBe('20 minutes');
    expect(elapsed.total).toBe('');
  });

  it('does not format a start time that is later than now', () => {
    const elapsed = getPendingActivityElapsed(
      {
        lastStartedTime: minutesAgo(-10),
        lastAttemptCompleteTime: minutesAgo(45),
      },
      minutesAgo(-5),
      now,
    );

    expect(elapsed).toEqual({ currentAttempt: '', total: '' });
  });

  it('measures against virtual time on a time-skipped workflow', () => {
    const virtualNow = new Date('2027-10-25T12:00:00.000Z');
    const workflow = {
      ...toWorkflowExecution(),
      workflowExtendedInfo: {
        timeSkippingInfo: { currentTime: virtualNow.toISOString() },
      },
    } satisfies WorkflowExecution;
    const virtualMinutesAgo = (minutes: number) =>
      new Date(virtualNow.getTime() - minutes * 60_000).toISOString();

    const elapsed = getPendingActivityElapsed(
      {
        lastStartedTime: virtualMinutesAgo(30),
        lastAttemptCompleteTime: null,
      },
      virtualMinutesAgo(120),
      getWorkflowCurrentTime(workflow, now.getTime()),
    );

    expect(elapsed.currentAttempt).toBe('30 minutes');
    expect(elapsed.total).toBe('2 hours');
  });

  it('returns empty strings when no time anchors exist', () => {
    const elapsed = getPendingActivityElapsed(
      { lastStartedTime: null, lastAttemptCompleteTime: null },
      undefined,
      now,
    );

    expect(elapsed).toEqual({ currentAttempt: '', total: '' });
  });
});
