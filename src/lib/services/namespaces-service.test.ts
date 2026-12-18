import { afterEach, describe, expect, it, vi } from 'vitest';

import { basePath } from '$lib/utilities/resolve-path';

import { fetchNamespaces } from './namespaces-service';
import { namespaces, namespacesLoading } from '../stores/namespaces';
import { toaster } from '../stores/toaster';
import { getApiOrigin } from '../utilities/get-api-origin';

vi.mock('../stores/toaster', () => ({ toaster: { push: vi.fn() } }));
vi.mock('../stores/namespaces', () => ({
  namespaces: { set: vi.fn() },
  namespacesLoading: { set: vi.fn() },
}));

const origin = getApiOrigin();

const createSuccessfulRequest = () =>
  vi.fn(() =>
    Promise.resolve({
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve({
          namespaces: [
            { namespaceInfo: { name: 'temporal-system' } },
            { namespaceInfo: { name: 'default' } },
          ],
        }),
    }),
  ) as unknown as typeof fetch;

const createUnsuccessfulRequest = (status = 500) =>
  vi.fn(() =>
    Promise.resolve({
      ok: false,
      status,
      statusText: 'error',
      json: () => Promise.resolve({}),
    }),
  ) as unknown as typeof fetch;

describe('fetchNamespaces', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should call fetch with the correct route', async () => {
    const request = createSuccessfulRequest();

    await fetchNamespaces({ runtimeEnvironment: { isCloud: false } }, request);
    expect(request).toHaveBeenCalledWith(
      `${origin}${basePath()}/api/v1/namespaces?`,
      {
        headers: {
          'Caller-Type': 'operator',
        },
      },
    );
  });

  it('should return an empty array if the runtime environment is cloud', async () => {
    const request = createSuccessfulRequest();

    await fetchNamespaces({ runtimeEnvironment: { isCloud: true } }, request);

    expect(request).not.toHaveBeenCalled();
    expect(namespaces.set).toHaveBeenCalledWith([]);
  });

  it('should return an empty array if the request fails', async () => {
    const request = createUnsuccessfulRequest();

    await fetchNamespaces({ runtimeEnvironment: { isCloud: false } }, request);

    expect(request).toHaveBeenCalled();
    expect(namespaces.set).toHaveBeenCalledWith([]);
  });

  it('should display a toast message if the request fails', async () => {
    const request = createUnsuccessfulRequest();

    await fetchNamespaces({ runtimeEnvironment: { isCloud: false } }, request);

    expect(request).toHaveBeenCalled();
    expect(toaster.push).toHaveBeenCalledWith({
      message: 'Unable to fetch namespaces',
      variant: 'error',
    });
  });

  it('should not display a toast message if the request is forbidden', async () => {
    const request = createUnsuccessfulRequest(403);

    await fetchNamespaces({ runtimeEnvironment: { isCloud: false } }, request);

    expect(namespaces.set).toHaveBeenCalledWith([]);
    expect(toaster.push).not.toHaveBeenCalled();
  });

  it('should not include "temporal-system" if showTemporalSystemNamespace is false', async () => {
    const request = createSuccessfulRequest();

    await fetchNamespaces(
      {
        runtimeEnvironment: { isCloud: false },
        showTemporalSystemNamespace: false,
      },
      request,
    );

    expect(namespaces.set).toHaveBeenCalledWith([
      { namespaceInfo: { name: 'default' } },
    ]);
  });

  it('should include "temporal-system" if showTemporalSystemNamespace is true', async () => {
    const request = createSuccessfulRequest();

    await fetchNamespaces(
      {
        runtimeEnvironment: { isCloud: false },
        showTemporalSystemNamespace: true,
      },
      request,
    );

    expect(namespaces.set).toHaveBeenCalledWith([
      { namespaceInfo: { name: 'temporal-system' } },
      { namespaceInfo: { name: 'default' } },
    ]);
  });

  it('should set namespacesLoading to true while fetching and false when done', async () => {
    const request = createSuccessfulRequest();

    await fetchNamespaces({ runtimeEnvironment: { isCloud: false } }, request);

    expect(namespacesLoading.set).toHaveBeenNthCalledWith(1, true);
    expect(namespacesLoading.set).toHaveBeenLastCalledWith(false);
  });

  it('should set namespacesLoading to false if the request fails', async () => {
    const request = createUnsuccessfulRequest();

    await fetchNamespaces({ runtimeEnvironment: { isCloud: false } }, request);

    expect(namespacesLoading.set).toHaveBeenLastCalledWith(false);
  });

  it('should set namespacesLoading to false without fetching if the runtime environment is cloud', async () => {
    const request = createSuccessfulRequest();

    await fetchNamespaces({ runtimeEnvironment: { isCloud: true } }, request);

    expect(namespacesLoading.set).toHaveBeenCalledTimes(1);
    expect(namespacesLoading.set).toHaveBeenCalledWith(false);
  });
});
