import { describe, expect, it } from 'vitest';

import type { NetworkError } from '$lib/types/global';

import { getResetErrorMessage } from './get-reset-error-message';

const networkError = (message?: string): NetworkError => ({
  statusCode: 400,
  statusText: 'Bad Request',
  response: {} as Response,
  message,
});

describe('getResetErrorMessage', () => {
  it('maps the batch-boundary rejection to the friendly message', () => {
    const err = networkError(
      'StateRebuilder unable to Rebuild mutable state to event ID: 5, version: 1, this event must be at the boundary',
    );

    expect(getResetErrorMessage(err)).toBe(
      "This event can't be used as a reset point. The server recorded it together with the event before it, so it can't reset to exactly this point. Choose an earlier event.",
    );
  });

  it('maps the no-pending-workflow-task rejection to the friendly message', () => {
    const err = networkError(
      'Can only reset workflow to event ID in range [WorkflowTaskScheduled +1, WorkflowTaskStarted + 1]: 7',
    );

    expect(getResetErrorMessage(err)).toBe(
      "This event can't be used as a reset point. Choose an event from while a workflow task was pending.",
    );
  });

  it('passes other network error messages through unchanged', () => {
    const err = networkError('workflow execution already completed');

    expect(getResetErrorMessage(err)).toBe(
      'workflow execution already completed',
    );
  });

  it('falls back to the unknown error message without a network message', () => {
    expect(getResetErrorMessage(networkError())).toBe(
      'An unknown error occurred.',
    );
    expect(getResetErrorMessage(networkError(''))).toBe(
      'An unknown error occurred.',
    );
    expect(getResetErrorMessage(new Error('boom'))).toBe(
      'An unknown error occurred.',
    );
    expect(getResetErrorMessage(undefined)).toBe('An unknown error occurred.');
  });
});
