import { get } from 'svelte/store';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { base } from '$app/paths';

import {
  authUser,
  authUserDisplayName,
  clearAuthUser,
  currentUser,
  getAuthUser,
  initializeAuthSession,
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
      `http://localhost:8233${base}/auth/logout`,
      {
        method: 'GET',
        credentials: 'include',
        redirect: 'manual',
      },
    );
    expect(getAuthUser()).toEqual({});
    expect(window.location.assign).toHaveBeenCalledWith(`${base}/`);
  });

  it('should clear local auth state even when the logout request fails', async () => {
    fetchSpy.mockRejectedValue(new Error('logout failed'));

    await logout();

    expect(getAuthUser()).toEqual({});
    expect(window.location.assign).toHaveBeenCalledWith(`${base}/`);
  });
});

describe('currentUser', () => {
  afterEach(() => {
    clearAuthUser();
    initializeAuthSession({ enabled: true });
  });

  it('exposes the local profile without the credentials', () => {
    setAuthUser({
      accessToken: 'example',
      name: 'Local User',
      picture: 'avatar',
    });
    expect(get(currentUser)).toEqual({
      displayName: 'Local User',
      picture: 'avatar',
      canLogOut: true,
    });
  });

  it('keeps the external profile in memory and clears stale credentials', () => {
    setAuthUser({ accessToken: 'old', name: 'Local User' });
    initializeAuthSession({
      enabled: true,
      sessionManagement: 'external',
      user: { displayName: 'Example User' },
    });

    expect(get(currentUser)).toEqual({
      displayName: 'Example User',
      canLogOut: false,
    });
    expect(get(authUser)).toEqual({});
    expect(localStorage.getItem('AuthUser')).toBe('{}');

    initializeAuthSession({ enabled: true });
    expect(get(currentUser)).toBeNull();
  });

  it('keeps anonymous access separate from a signed-in user', () => {
    setAuthUser({ accessToken: 'old', name: 'Local User' });
    initializeAuthSession({ enabled: false });
    expect(get(currentUser)).toBeNull();
    expect(get(authUser)).toEqual({});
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
