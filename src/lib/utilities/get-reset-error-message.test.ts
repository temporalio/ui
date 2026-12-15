import { describe, expect, it } from 'vitest';

import { translate } from '$lib/i18n/translate';

import { getResetErrorMessage } from './get-reset-error-message';

const networkError = (message?: string) => ({
  statusCode: 400,
  statusText: 'Bad Request',
  response: {},
  message,
});

describe('getResetErrorMessage', () => {
  it('explains when the event cannot be used as a reset point', () => {
    const error = networkError(
      'StateRebuilder unable to Rebuild mutable state to event ID: 8, version: 0, this event must be at the boundary',
    );

    expect(getResetErrorMessage(error)).toBe(
      translate('workflows.reset-event-not-at-boundary'),
    );
  });

  it('returns other server messages unchanged', () => {
    const error = networkError(
      'Workflow task finish ID must be > 1 && <= workflow last event ID.',
    );

    expect(getResetErrorMessage(error)).toBe(
      'Workflow task finish ID must be > 1 && <= workflow last event ID.',
    );
  });

  it('returns the unknown error message when the server gives no message', () => {
    expect(getResetErrorMessage(networkError())).toBe(
      translate('common.unknown-error'),
    );
  });

  it('returns the unknown error message for errors that are not network errors', () => {
    expect(getResetErrorMessage(new Error('Failed to fetch'))).toBe(
      translate('common.unknown-error'),
    );
  });
});
