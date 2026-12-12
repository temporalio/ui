import { get } from 'svelte/store';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { base } from '$app/paths';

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
  beforeEach(() => {
    Object.defineProperty(window, 'location', { value: fakeLocation });
    setAuthUser({ accessToken: 'token' });
  });

  afterEach(() => {
    clearAuthUser();
    Object.defineProperty(window, 'location', { value: realLocation });
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('should clear local auth state and navigate to the backend logout endpoint', async () => {
    await logout();

    expect(getAuthUser()).toEqual({});
    expect(window.location.assign).toHaveBeenCalledWith(
      `http://localhost:8233${base}/auth/logout`,
    );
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
