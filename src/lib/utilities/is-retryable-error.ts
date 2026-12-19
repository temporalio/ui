const RETRYABLE_CLIENT_STATUS_CODES = new Set([
  408, // Request Timeout
  429, //Too Many Requests
]);

export const isRetryableError = (error: unknown): boolean => {
  if (error instanceof DOMException && error.name === 'AbortError') {
    return false;
  }

  const statusCode =
    typeof error === 'object' && error !== null && 'statusCode' in error
      ? error.statusCode
      : undefined;

  if (typeof statusCode !== 'number') {
    return true;
  }

  return statusCode >= 500 || RETRYABLE_CLIENT_STATUS_CODES.has(statusCode);
};
