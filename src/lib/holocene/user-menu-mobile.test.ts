import { render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it } from 'vitest';

import '$lib/test-utilities/jsdom-browser-apis';

import { appPalette } from '$lib/components/app-palette/app-palette-state.svelte';
import AppPalette from '$lib/components/app-palette/app-palette.svelte';
import { registerToolSet } from '$lib/components/app-palette/registry.svelte';
import {
  authUser,
  clearAuthUser,
  initializeAuthSession,
} from '$lib/stores/auth-user';

import UserMenuMobile from './user-menu-mobile.svelte';

describe('UserMenuMobile', () => {
  const unregister: (() => void)[] = [];

  afterEach(() => {
    unregister.splice(0).forEach((remove) => remove());
    appPalette.open = false;
    clearAuthUser();
    initializeAuthSession({ enabled: true });
  });

  it('shows the gateway profile without a local logout action', () => {
    initializeAuthSession({
      enabled: true,
      sessionManagement: 'external',
      user: { displayName: 'Example User' },
    });
    render(UserMenuMobile, { props: { logout: () => {} } });

    expect(screen.getByTestId('user-display-name').textContent).toContain(
      'Example User',
    );
    expect(screen.queryByTestId('log-out')).toBeNull();
  });

  it('shows the user email when present', () => {
    authUser.set({
      accessToken: 'token',
      email: 'test@temporal.io',
      name: 'Test User',
    });
    render(UserMenuMobile, { props: { logout: () => {} } });

    expect(screen.getByTestId('user-display-name').textContent).toContain(
      'test@temporal.io',
    );
  });

  it('hides profile actions for anonymous access', () => {
    initializeAuthSession({ enabled: false });
    render(UserMenuMobile, { props: { logout: () => {} } });
    expect(screen.queryByTestId('user-display-name')).toBeNull();
    expect(screen.queryByTestId('log-out')).toBeNull();
  });

  it('shows the user name when the email is missing', () => {
    authUser.set({ accessToken: 'token', name: 'Test User' });
    render(UserMenuMobile, { props: { logout: () => {} } });
    expect(screen.getByTestId('log-out')).toBeDefined();

    expect(screen.getByTestId('user-display-name').textContent).toContain(
      'Test User',
    );
  });

  it('hides the command palette button when the palette has no tools', () => {
    render(UserMenuMobile, { props: { logout: () => {} } });

    expect(screen.queryByTestId('command-palette')).toBeNull();
  });

  it('opens the palette from the command palette button', async () => {
    unregister.push(
      registerToolSet({
        id: 'dev',
        label: 'Dev',
        key: 'd',
        tools: [{ id: 'probe', section: 'Probe', items: () => [] }],
      }),
    );
    render(AppPalette, { props: { facts: { env: 'local' } } });
    render(UserMenuMobile, { props: { logout: () => {} } });

    (await screen.findByTestId('command-palette')).click();
    expect(appPalette.open).toBe(true);
  });
});
