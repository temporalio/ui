import { describe, expect, test } from 'vitest';

import { getResetErrorMessage } from './get-reset-error-message';

const networkError = (message: string) => ({
  statusCode: 400,
  statusText: 'Bad Request',
  response: {},
  message,
});

describe('getResetErrorMessage', () => {
  test('maps the batch boundary rejection to the friendly message', () => {
    const error = networkError(
      'StateRebuilder unable to Rebuild mutable state to event ID: 12, version: 3, this event must be at the boundary',
    );

    expect(getResetErrorMessage(error)).toBe(
      "This event can't be used as a reset point. The server recorded it together with the event before it, so it can't reset to exactly this point. Choose an earlier event.",
    );
  });

  test('maps the out-of-range rejection to the friendly message', () => {
    const error = networkError(
      'Can only reset workflow to event ID in range [WorkflowTaskScheduled +1, WorkflowTaskStarted + 1]: 12',
    );

    expect(getResetErrorMessage(error)).toBe(
      "This event can't be used as a reset point. Choose an event from while a workflow task was pending.",
    );
  });

  test('passes other network error messages through unchanged', () => {
    const error = networkError('Workflow execution already completed.');

    expect(getResetErrorMessage(error)).toBe(
      'Workflow execution already completed.',
    );
  });

  test('falls back for a network error with an empty message', () => {
    expect(getResetErrorMessage(networkError(''))).toBe(
      'An unknown error occurred.',
    );
  });

  test('falls back for non-network errors', () => {
    expect(getResetErrorMessage(new Error('Failed to fetch'))).toBe(
      'An unknown error occurred.',
    );
    expect(getResetErrorMessage(null)).toBe('An unknown error occurred.');
  });
});
