import { describe, expect, it } from 'vitest';

import { isRetryableError } from './is-retryable-error';

const networkError = (statusCode: number) => ({
  statusCode,
  statusText: 'Error',
  response: {},
});

describe('isRetryableError', () => {
  it('treats errors without a status code as retryable', () => {
    expect(isRetryableError(new TypeError('Failed to fetch'))).toBe(true);
    expect(isRetryableError(new Error('Lock not available'))).toBe(true);
    expect(isRetryableError(new SyntaxError('Unexpected token <'))).toBe(true);
    expect(isRetryableError({ error: 'timeout' })).toBe(true);
    expect(isRetryableError(undefined)).toBe(true);
  });

  it('treats server errors, timeouts and rate limits as retryable', () => {
    expect(isRetryableError(networkError(500))).toBe(true);
    expect(isRetryableError(networkError(502))).toBe(true);
    expect(isRetryableError(networkError(503))).toBe(true);
    expect(isRetryableError(networkError(504))).toBe(true);
    expect(isRetryableError(networkError(408))).toBe(true);
    expect(isRetryableError(networkError(429))).toBe(true);
  });

  it('does not treat other client errors as retryable', () => {
    expect(isRetryableError(networkError(400))).toBe(false);
    expect(isRetryableError(networkError(401))).toBe(false);
    expect(isRetryableError(networkError(403))).toBe(false);
    expect(isRetryableError(networkError(404))).toBe(false);
  });

  it('does not treat aborted requests as retryable', () => {
    expect(
      isRetryableError(new DOMException('The user aborted', 'AbortError')),
    ).toBe(false);
  });
});
