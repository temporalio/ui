import { get } from 'svelte/store';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { basePath } from '$lib/utilities/resolve-path';

import {
  authUser,
  authUserDisplayName,
  clearAuthUser,
  getAuthUser,
  logout,
  setAuthUser,
} from './auth-user';

const realLocation = window.location;
const fakeLocation = {
  origin: 'https://temporal.io',
  assign: vi.fn(),
};

describe('auth-user logout', () => {
  let fetchSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchSpy = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchSpy);
    Object.defineProperty(window, 'location', { value: fakeLocation });
    setAuthUser({ accessToken: 'token' });
  });

  afterEach(() => {
    clearAuthUser();
    Object.defineProperty(window, 'location', { value: realLocation });
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('should call the backend logout endpoint and clear local auth state', async () => {
    await logout();

    expect(fetchSpy).toHaveBeenCalledWith(
      `http://localhost:8233${basePath()}/auth/logout`,
      {
        method: 'GET',
        credentials: 'include',
        redirect: 'manual',
      },
    );
    expect(getAuthUser()).toEqual({});
    expect(window.location.assign).toHaveBeenCalledWith(`${basePath()}/`);
  });

  it('should clear local auth state even when the logout request fails', async () => {
    fetchSpy.mockRejectedValue(new Error('logout failed'));

    await logout();

    expect(getAuthUser()).toEqual({});
    expect(window.location.assign).toHaveBeenCalledWith(`${basePath()}/`);
  });
});

describe('authUserDisplayName', () => {
  afterEach(() => {
    clearAuthUser();
  });

  it('returns the email when present', () => {
    authUser.set({ email: 'test@temporal.io', name: 'Test User' });
    expect(get(authUserDisplayName)).toBe('test@temporal.io');
  });

  it('falls back to the name when the email is missing', () => {
    authUser.set({ name: 'Test User' });
    expect(get(authUserDisplayName)).toBe('Test User');
  });

  it('falls back to the name when the email is empty', () => {
    authUser.set({ email: '', name: 'Test User' });
    expect(get(authUserDisplayName)).toBe('Test User');
  });

  it('falls back to the name when the email is whitespace', () => {
    authUser.set({ email: '  ', name: 'Test User' });
    expect(get(authUserDisplayName)).toBe('Test User');
  });

  it('returns an empty string when neither is present', () => {
    authUser.set({});
    expect(get(authUserDisplayName)).toBe('');
  });
});
