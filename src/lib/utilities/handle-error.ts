import { get } from 'svelte/store';

import { BROWSER } from 'esm-env';

import { networkError } from '$lib/stores/error';
import { lastUsedNamespace } from '$lib/stores/namespaces';
import { page } from '$lib/stores/page';
import { toaster } from '$lib/stores/toaster';
import type { NetworkError } from '$lib/types/global';

import { has } from './has';
import { isNetworkError } from './is-network-error';
import type { APIErrorResponse, TemporalAPIError } from './request-from-api';
import { routeForAuthenticationRedirect, routeForLoginPage } from './route-for';

interface NetworkErrorWithReport extends NetworkError {
  report?: boolean;
}

export const FORBIDDEN_ERROR_MESSAGE =
  'You are signed in, but you do not have permission to access this Temporal resource. Ask your administrator for access.';

export const handleError = (
  error: unknown,
  toasts = toaster,
  errors = networkError,
  isBrowser = BROWSER,
): void => {
  if (error instanceof DOMException && error.name === 'AbortError') {
    return;
  }

  if (typeof error === 'string') {
    toasts.push({ variant: 'error', message: error });
  } else {
    (error as NetworkErrorWithReport).report = false;
  }

  if (error instanceof Error) {
    toasts.push({ variant: 'error', message: error.message });
  }

  if (isUnauthorized(error) && isBrowser) {
    window.location.assign(routeForCurrentAuthSettings());
  }

  if (isForbidden(error) && isBrowser) {
    redirectForbidden();
  }

  if (isNetworkError(error)) {
    toasts.push({
      variant: 'error',
      message: `${error.statusCode} ${error.statusText}`,
    });
    // Re-throw error to prevent other code from attempting to render
    errors.set(error);
  }

  throw error;
};

export const handleUnauthorizedOrForbiddenError = (
  error: APIErrorResponse,
  isBrowser = BROWSER,
): void => {
  if (isUnauthorized(error) && isBrowser) {
    window.location.assign(routeForCurrentAuthSettings());
    return;
  }

  if (isForbidden(error) && isBrowser) {
    redirectForbidden();
    return;
  }
};

export const isUnauthorized = (error: unknown): error is TemporalAPIError => {
  return hasStatusCode(error, 401);
};

export const isForbidden = (error: unknown): error is TemporalAPIError => {
  return hasStatusCode(error, 403);
};

export const isNotFound = (error: unknown): error is TemporalAPIError => {
  return hasStatusCode(error, 404);
};

export const isNotImplemented = (error: unknown): error is TemporalAPIError => {
  return hasStatusCode(error, 501);
};

const hasStatusCode = (
  error: unknown,
  statusCode: number | string,
): error is TemporalAPIError => {
  if (has(error, 'statusCode')) {
    return error.statusCode === statusCode;
  }

  if (has(error, 'status')) {
    return error.status === statusCode;
  }

  return false;
};

const redirectForbidden = (): void => {
  const settings = get(page)?.data?.settings;
  if (settings && !settings.auth) return;

  lastUsedNamespace.set('default');
  window.location.assign(routeForLoginPage(FORBIDDEN_ERROR_MESSAGE));
};

const routeForCurrentAuthSettings = (): string => {
  const settings = get(page)?.data?.settings;
  if (!settings) return routeForLoginPage();

  return routeForAuthenticationRedirect(
    settings,
    new URL(window.location.href),
  );
};
