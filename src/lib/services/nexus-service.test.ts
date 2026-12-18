import { describe, expect, it, vi } from 'vitest';

import { base } from '$app/paths';

import { getApiOrigin } from '$lib/utilities/get-api-origin';

import { fetchPaginatedNexusEndpoints } from './nexus-service';

const url = `${getApiOrigin()}${base}/api/v1/nexus/endpoints`;
const options = { headers: { 'Caller-Type': 'operator' } };

const mockRequest = (body: unknown) =>
  vi.fn(() =>
    Promise.resolve({
      ok: true,
      status: 200,
      json: () => Promise.resolve(body),
    }),
  ) as unknown as typeof fetch;

describe('fetchPaginatedNexusEndpoints', () => {
  it('should request only the first page and return its next page token', async () => {
    const endpoints = [{ id: 'ep-1', spec: { name: 'endpoint-1' } }];
    const request = mockRequest({ endpoints, nextPageToken: 'page-2' });

    const fetchPage = await fetchPaginatedNexusEndpoints('', request);
    const result = await fetchPage(100, '');

    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith(
      `${url}?name=&pageSize=100&nextPageToken=`,
      options,
    );
    expect(result).toEqual({ items: endpoints, nextPageToken: 'page-2' });
  });

  it('should pass the search, page size and page token', async () => {
    const endpoints = [{ id: 'ep-3', spec: { name: 'endpoint-3' } }];
    const request = mockRequest({ endpoints, nextPageToken: '' });

    const fetchPage = await fetchPaginatedNexusEndpoints('endpoint', request);
    const result = await fetchPage(250, 'page-2');

    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith(
      `${url}?name=endpoint&pageSize=250&nextPageToken=page-2`,
      options,
    );
    expect(result).toEqual({ items: endpoints, nextPageToken: '' });
  });

  it('should return no items when the response has no endpoints', async () => {
    const fetchPage = await fetchPaginatedNexusEndpoints('', mockRequest({}));

    expect(await fetchPage(100, '')).toEqual({ items: [], nextPageToken: '' });
  });
});
