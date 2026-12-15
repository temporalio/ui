import { describe, expect, it } from 'vitest';

import type { WorkflowEvent } from '$lib/types/events';

import { getResetEvents } from './get-reset-events';

const toHistory = (eventTypes: string[], firstEventId = 1): WorkflowEvent[] =>
  eventTypes.map(
    (eventType, index) =>
      ({
        id: String(firstEventId + index),
        eventId: String(firstEventId + index),
        eventType,
      }) as WorkflowEvent,
  );

const resetEventIds = (events: WorkflowEvent[]) =>
  getResetEvents(events).map((event) => event.id);

describe('getResetEvents', () => {
  it('returns workflow task started and finished events', () => {
    const history = toHistory([
      'WorkflowExecutionStarted',
      'WorkflowExecutionSignaled',
      'WorkflowTaskScheduled',
      'WorkflowTaskStarted',
      'WorkflowTaskCompleted',
      'TimerStarted',
      'TimerFired',
      'WorkflowTaskScheduled',
      'WorkflowTaskStarted',
      'WorkflowTaskFailed',
      'WorkflowTaskScheduled',
      'WorkflowTaskStarted',
      'WorkflowTaskTimedOut',
    ]);

    expect(resetEventIds(history)).toEqual(['4', '5', '9', '10', '12', '13']);
  });

  it('returns every event recorded while a workflow task waits for a worker', () => {
    const history = toHistory([
      'WorkflowExecutionStarted',
      'WorkflowExecutionSignaled',
      'WorkflowTaskScheduled',
      'WorkflowExecutionSignaled',
      'WorkflowExecutionSignaled',
    ]);

    expect(resetEventIds(history)).toEqual(['4', '5']);
  });

  it('returns a workflow task that timed out before a worker started it', () => {
    const history = toHistory([
      'WorkflowExecutionStarted',
      'WorkflowTaskScheduled',
      'WorkflowExecutionSignaled',
      'WorkflowTaskTimedOut',
      'WorkflowTaskScheduled',
      'WorkflowTaskStarted',
      'WorkflowTaskCompleted',
      'WorkflowExecutionSignaled',
    ]);

    expect(resetEventIds(history)).toEqual(['3', '4', '6', '7']);
  });

  it('returns the signal that arrived before a scheduled workflow task started', () => {
    const history = toHistory([
      'WorkflowExecutionStarted',
      'WorkflowTaskScheduled',
      'WorkflowExecutionSignaled',
      'WorkflowTaskStarted',
      'WorkflowTaskCompleted',
    ]);

    expect(resetEventIds(history)).toEqual(['3', '4', '5']);
  });

  it('returns a signal recorded while a failed workflow task is retried', () => {
    const history = toHistory([
      'WorkflowExecutionStarted',
      'WorkflowTaskScheduled',
      'WorkflowTaskStarted',
      'WorkflowTaskFailed',
      'WorkflowExecutionSignaled',
      'WorkflowTaskScheduled',
      'WorkflowTaskStarted',
      'WorkflowTaskFailed',
    ]);

    expect(resetEventIds(history)).toEqual(['3', '4', '5', '7', '8']);
  });

  it('returns nothing after a completed workflow task until the next one is scheduled', () => {
    const history = toHistory([
      'WorkflowExecutionStarted',
      'WorkflowTaskScheduled',
      'WorkflowTaskStarted',
      'WorkflowTaskCompleted',
      'TimerStarted',
      'WorkflowExecutionSignaled',
    ]);

    expect(resetEventIds(history)).toEqual(['3', '4']);
  });

  it('skips an activity result written with its ActivityTaskStarted', () => {
    const history = toHistory([
      'WorkflowExecutionStarted',
      'WorkflowTaskScheduled',
      'WorkflowTaskStarted',
      'WorkflowTaskCompleted',
      'ActivityTaskScheduled',
      'WorkflowExecutionSignaled',
      'WorkflowTaskScheduled',
      'ActivityTaskStarted',
      'ActivityTaskCompleted',
      'WorkflowTaskStarted',
      'WorkflowTaskCompleted',
    ]);

    expect(resetEventIds(history)).toEqual(['3', '4', '8', '10', '11']);
  });

  it('returns nothing when no workflow task has been scheduled', () => {
    const history = toHistory([
      'WorkflowExecutionStarted',
      'WorkflowExecutionSignaled',
    ]);

    expect(resetEventIds(history)).toEqual([]);
  });

  it('returns a signal after a failed workflow task when earlier history is not loaded', () => {
    const history = [
      ...toHistory(['WorkflowExecutionStarted', 'WorkflowTaskScheduled']),
      ...toHistory(
        [
          'WorkflowTaskStarted',
          'WorkflowTaskFailed',
          'WorkflowExecutionSignaled',
        ],
        50,
      ),
    ];

    expect(resetEventIds(history)).toEqual(['50', '51', '52']);
  });

  it('returns a signal after a timed out workflow task when earlier history is not loaded', () => {
    const history = [
      ...toHistory(['WorkflowExecutionStarted', 'WorkflowTaskScheduled']),
      ...toHistory(['WorkflowTaskTimedOut', 'WorkflowExecutionSignaled'], 40),
    ];

    expect(resetEventIds(history)).toEqual(['40', '41']);
  });

  it('skips a signal after a completed workflow task when earlier history is not loaded', () => {
    const history = [
      ...toHistory(['WorkflowExecutionStarted', 'WorkflowTaskScheduled']),
      ...toHistory(
        [
          'WorkflowTaskStarted',
          'WorkflowTaskCompleted',
          'WorkflowExecutionSignaled',
        ],
        60,
      ),
    ];

    expect(resetEventIds(history)).toEqual(['60', '61']);
  });

  it('falls back to the event type when the previous event is not loaded', () => {
    const history = [
      ...toHistory(['WorkflowExecutionStarted', 'WorkflowTaskScheduled']),
      ...toHistory(['WorkflowTaskCompleted', 'WorkflowExecutionSignaled'], 10),
    ];

    expect(resetEventIds(history)).toEqual(['10']);
  });
});
