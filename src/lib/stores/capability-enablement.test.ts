import { get, type writable as writableFunc } from 'svelte/store';

import { describe, expect, test, vi } from 'vitest';

import { prefixSearchEnabled } from './capability-enablement';

const mockedPageStore = await vi.hoisted(async () => {
  const { writable } = await vi.importActual<{
    writable: typeof writableFunc;
  }>('svelte/store');

  const writableStore = writable();
  return {
    subscribe: writableStore.subscribe,
    mockSetSubscribeValue: (value: unknown): void => writableStore.set(value),
  };
});

vi.mock('$lib/stores/page', () => ({
  page: mockedPageStore,
}));

describe('prefixSearchEnabled store', () => {
  test('returns true when the server version is at least 1.23.0', () => {
    mockedPageStore.mockSetSubscribeValue({
      data: { cluster: { serverVersion: '1.23.0' }, systemInfo: {} },
    });

    expect(get(prefixSearchEnabled)).toBe(true);
  });

  test('returns true when the prefixSearch capability is set', () => {
    mockedPageStore.mockSetSubscribeValue({
      data: {
        cluster: { serverVersion: '1.22.0' },
        systemInfo: { capabilities: { prefixSearch: true } },
      },
    });

    expect(get(prefixSearchEnabled)).toBe(true);
  });

  test('returns true when the server version is reported as "cloud" without capabilities', () => {
    mockedPageStore.mockSetSubscribeValue({
      data: { cluster: { serverVersion: 'cloud' }, systemInfo: {} },
    });

    expect(get(prefixSearchEnabled)).toBe(true);
  });

  test('returns false for an older server without the capability', () => {
    mockedPageStore.mockSetSubscribeValue({
      data: { cluster: { serverVersion: '1.22.0' }, systemInfo: {} },
    });

    expect(get(prefixSearchEnabled)).toBe(false);
  });
});
