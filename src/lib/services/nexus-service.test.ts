import { afterEach, describe, expect, it, vi } from 'vitest';

import { base } from '$app/paths';

import { getApiOrigin } from '$lib/utilities/get-api-origin';

import { fetchNexusEndpoints } from './nexus-service';

const origin = getApiOrigin();

describe('fetchNexusEndpoints', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should return endpoints from a single page when nextPageToken is absent', async () => {
    const request = vi.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            endpoints: [{ id: 'ep-1', spec: { name: 'endpoint-1' } }],
          }),
      }),
    ) as unknown as typeof fetch;

    const endpoints = await fetchNexusEndpoints('', request);

    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith(
      `${origin}${base}/api/v1/nexus/endpoints?name=`,
      {
        headers: {
          'Caller-Type': 'operator',
        },
      },
    );
    expect(endpoints).toEqual([{ id: 'ep-1', spec: { name: 'endpoint-1' } }]);
  });

  it('should paginate through all pages when nextPageToken is returned', async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            endpoints: [
              { id: 'ep-1', spec: { name: 'endpoint-1' } },
              { id: 'ep-2', spec: { name: 'endpoint-2' } },
            ],
            nextPageToken: 'page-2-token',
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            endpoints: [{ id: 'ep-3', spec: { name: 'endpoint-3' } }],
            nextPageToken: '',
          }),
      }) as unknown as typeof fetch;

    const endpoints = await fetchNexusEndpoints('my-endpoint', request);

    expect(request).toHaveBeenCalledTimes(2);
    expect(request).toHaveBeenNthCalledWith(
      1,
      `${origin}${base}/api/v1/nexus/endpoints?name=my-endpoint`,
      {
        headers: {
          'Caller-Type': 'operator',
        },
      },
    );
    expect(request).toHaveBeenNthCalledWith(
      2,
      `${origin}${base}/api/v1/nexus/endpoints?name=my-endpoint&next_page_token=page-2-token`,
      {
        headers: {
          'Caller-Type': 'operator',
        },
      },
    );
    expect(endpoints).toEqual([
      { id: 'ep-1', spec: { name: 'endpoint-1' } },
      { id: 'ep-2', spec: { name: 'endpoint-2' } },
      { id: 'ep-3', spec: { name: 'endpoint-3' } },
    ]);
  });

  it('should return an empty array when the response has no endpoints', async () => {
    const request = vi.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({}),
      }),
    ) as unknown as typeof fetch;

    const endpoints = await fetchNexusEndpoints('', request);

    expect(endpoints).toEqual([]);
  });
});
