import { describe, expect, it } from 'vitest';

import { isAuthorized } from './is-authorized';

const user = {
  accessToken: 'xxx',
};

const noUser = {
  name: 'name',
  email: 'email',
  picture: 'picture',
  idToken: 'idToken',
};

const getSettings = (enabled: boolean) => ({
  auth: {
    enabled,
    options: [],
  },
  baseUrl: 'www.base.com',
  defaultNamespace: 'default',
  showTemporalSystemNamespace: false,
  runtimeEnvironment: {
    isCloud: false,
    isLocal: true,
    envOverride: false,
  },
});

describe('isAuthorized', () => {
  it('accepts the verified external profile without a browser token', () => {
    const settings = getSettings(true);
    expect(
      isAuthorized(
        {
          ...settings,
          auth: {
            ...settings.auth,
            sessionManagement: 'external',
            user: { displayName: 'Example User' },
          },
        },
        noUser,
      ),
    ).toBe(true);
  });

  it('does not accept a stale local token for an external session without a user', () => {
    const settings = getSettings(true);
    expect(
      isAuthorized(
        {
          ...settings,
          auth: { ...settings.auth, sessionManagement: 'external' },
        },
        user,
      ),
    ).toBe(false);
  });

  it('should return true if auth no enabled and no user', () => {
    expect(isAuthorized(getSettings(false), noUser)).toBe(true);
  });
  it('should return true if auth no enabled and user', () => {
    expect(isAuthorized(getSettings(false), user)).toBe(true);
  });
  it('should return false if auth enabled and no user', () => {
    expect(isAuthorized(getSettings(true), noUser)).toBe(false);
  });
  it('should return true if auth enabled and user', () => {
    expect(isAuthorized(getSettings(true), user)).toBe(true);
  });
});
