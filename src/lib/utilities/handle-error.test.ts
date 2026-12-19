import { get } from 'svelte/store';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { page } from '$app/stores';

import { initializeAuthSession } from '$lib/stores/auth-user';
import { lastUsedNamespace } from '$lib/stores/namespaces';

import {
  FORBIDDEN_ERROR_MESSAGE,
  handleError,
  handleUnauthorizedOrForbiddenError,
} from './handle-error';
import { routeForAuthenticationRedirect, routeForLoginPage } from './route-for';

const realLocation = window.location.assign;
const fakeLocation = {
  href: 'https://t.io/foo',
  origin: 'https://t.io',
  assign: vi.fn(),
};

describe('handleError', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'location', { value: fakeLocation });
  });

  afterEach(() => {
    get(page).data.settings.auth.redirectToProvider = false;
    initializeAuthSession({ enabled: true });
    Object.defineProperty(window, 'location', { value: realLocation });
    vi.clearAllMocks();
  });

  it.each([401, 403])(
    'leaves proxy session errors to the gateway (%s)',
    (status) => {
      initializeAuthSession({
        enabled: true,
        sessionManagement: 'external',
        user: { displayName: 'Example User' },
      });
      expect(() => handleError({ status })).toThrow();
      expect(window.location.assign).not.toHaveBeenCalled();
    },
  );

  it('should redirect if it is an unauthorized error with status', () => {
    const error = {
      status: 401,
      statusText: 'Unauthorized',
      response: null as unknown as Response,
    };

    expect(() => handleError(error)).toThrowError();
    expect(window.location.assign).toHaveBeenCalledWith(routeForLoginPage());
  });

  it('should redirect to SSO if it is unauthorized and redirectToProvider is enabled', () => {
    get(page).data.settings.auth.redirectToProvider = true;
    get(page).data.settings.baseUrl = 'https://t.io';
    const error = {
      status: 401,
      statusText: 'Unauthorized',
      response: null as unknown as Response,
    };

    expect(() => handleError(error)).toThrowError();
    expect(window.location.assign).toHaveBeenCalledWith(
      routeForAuthenticationRedirect(
        get(page).data.settings,
        new URL(fakeLocation.href),
      ),
    );
  });

  it('should redirect if it is an unauthorized error with statusCode', () => {
    const error = {
      statusCode: 401,
      statusText: 'Unauthorized',
      response: null as unknown as Response,
    };

    expect(() => handleError(error)).toThrowError();
    expect(window.location.assign).toHaveBeenCalledWith(routeForLoginPage());
  });

  it('should redirect to the login page with an error if it is a forbidden error with statusCode', () => {
    const error = {
      statusCode: 403,
      statusText: 'Forbidden',
      response: null as unknown as Response,
    };

    expect(() => handleError(error)).toThrowError();
    expect(window.location.assign).toHaveBeenCalledWith(
      routeForLoginPage(FORBIDDEN_ERROR_MESSAGE),
    );
  });

  it('should redirect to the login page with an error if it is a forbidden error with status', () => {
    const error = {
      status: 403,
      statusText: 'Forbidden',
      response: null as unknown as Response,
    };

    expect(() => handleError(error)).toThrowError();
    expect(window.location.assign).toHaveBeenCalledWith(
      routeForLoginPage(FORBIDDEN_ERROR_MESSAGE),
    );
  });

  it('should not redirect to SSO if it is forbidden and redirectToProvider is enabled', () => {
    get(page).data.settings.auth.redirectToProvider = true;
    const error = {
      status: 403,
      statusText: 'Forbidden',
      response: null as unknown as Response,
    };

    expect(() => handleError(error)).toThrowError();
    expect(window.location.assign).toHaveBeenCalledWith(
      routeForLoginPage(FORBIDDEN_ERROR_MESSAGE),
    );
  });

  it('should reset the last used namespace if it is a forbidden error', () => {
    lastUsedNamespace.set('payments');
    const error = {
      status: 403,
      statusText: 'Forbidden',
      response: null as unknown as Response,
    };

    expect(() => handleError(error)).toThrowError();
    expect(get(lastUsedNamespace)).toBe('default');
  });

  it('should not redirect or reset the last used namespace if it is forbidden and the settings have no auth', () => {
    const settings = get(page).data.settings;
    const { auth } = settings;
    lastUsedNamespace.set('payments');
    delete (settings as Partial<typeof settings>).auth;
    const error = {
      status: 403,
      statusText: 'Forbidden',
      response: null as unknown as Response,
    };

    try {
      expect(() => handleError(error)).toThrowError();
      expect(window.location.assign).not.toHaveBeenCalled();
      expect(get(lastUsedNamespace)).toBe('payments');
    } finally {
      settings.auth = auth;
      lastUsedNamespace.set('default');
    }
  });

  it('should not redirect if not 401/403', () => {
    const error = {
      statusText: 'Forbidden',
      response: null as unknown as Response,
    };

    expect(() => handleError(error)).toThrowError();
    expect(window.location.assign).not.toHaveBeenCalled();
  });

  it('should add toast if it is a NetworkError', () => {
    const error = {
      statusCode: 500,
      statusText: 'Uh oh',
      response: 'lol' as unknown as Response,
    };

    const toasts = {
      push: vi.fn(),
    };

    const errors = {
      set: vi.fn(),
    };

    expect(() => handleError(error, toasts, errors)).toThrowError();
    expect(toasts.push).toHaveBeenCalledWith({
      variant: 'error',
      message: '500 Uh oh',
    });
    expect(errors.set).toHaveBeenCalledWith({ ...error });
  });

  it('should add a toast on a string error', () => {
    const toasts = {
      push: vi.fn(),
    };

    expect(() => handleError(new Error('lol'), toasts)).toThrowError();
    expect(toasts.push).toHaveBeenCalledWith({
      variant: 'error',
      message: 'lol',
    });
  });

  it('should add a toast on an error', () => {
    const toasts = {
      push: vi.fn(),
    };

    expect(() => handleError(new Error('lol'), toasts)).toThrowError();
    expect(toasts.push).toHaveBeenCalledWith({
      variant: 'error',
      message: 'lol',
    });
  });
});

describe('handleUnauthorizedOrForbiddenError', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'location', { value: fakeLocation });
  });

  afterEach(() => {
    get(page).data.settings.auth.redirectToProvider = false;
    Object.defineProperty(window, 'location', { value: realLocation });
    vi.clearAllMocks();
  });

  it('should redirect to SSO if it is unauthorized and redirectToProvider is enabled', () => {
    get(page).data.settings.auth.redirectToProvider = true;
    get(page).data.settings.baseUrl = 'https://t.io';

    handleUnauthorizedOrForbiddenError({
      status: 401,
      statusText: 'Unauthorized',
      body: { code: 16, message: 'Request unauthenticated', details: [] },
    });

    expect(window.location.assign).toHaveBeenCalledWith(
      routeForAuthenticationRedirect(
        get(page).data.settings,
        new URL(fakeLocation.href),
      ),
    );
  });

  it('should redirect to the login page with an error if it is forbidden and redirectToProvider is enabled', () => {
    get(page).data.settings.auth.redirectToProvider = true;

    handleUnauthorizedOrForbiddenError({
      status: 403,
      statusText: 'Forbidden',
      body: { code: 7, message: 'Request unauthorized', details: [] },
    });

    expect(window.location.assign).toHaveBeenCalledWith(
      routeForLoginPage(FORBIDDEN_ERROR_MESSAGE),
    );
  });
});
