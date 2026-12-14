import { afterEach, describe, expect, it, vi } from 'vitest';

import { initCoreProvider } from '$lib/utilities/core-provider';

import { fetchRawHistory, RawHistoryError } from './events-service';

const parameters = {
  namespace: 'default',
  workflowId: 'wf/1',
  runId: 'run-1',
};

const respond = (status: number, body = '[]') =>
  new Response(body, { status, statusText: `status ${status}` });

describe('fetchRawHistory', () => {
  afterEach(() => {
    initCoreProvider({ getAccessToken: async () => '' });
  });

  it('sends the request through the pre-request hook so it carries credentials', async () => {
    initCoreProvider({
      getAccessToken: async () => 'token',
      api: {
        preRequest: async (ctx) => ({
          ...ctx,
          options: {
            ...ctx.options,
            headers: {
              ...(ctx.options.headers as Record<string, string>),
              Authorization: 'Bearer token',
            },
          },
        }),
      },
    });
    const request = vi.fn(async () => respond(200, '[{"event_id":1}]'));

    const blob = await fetchRawHistory(parameters, request);

    expect(await blob.text()).toBe('[{"event_id":1}]');
    expect(request).toHaveBeenCalledTimes(1);
    const [url, options] = request.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toContain(
      '/namespaces/default/workflows/wf%2F1/run/run-1/history.json',
    );
    expect(options.headers).toMatchObject({
      Authorization: 'Bearer token',
      'Caller-Type': 'operator',
    });
  });

  it('retries through the post-response hook, for example after a token refresh', async () => {
    initCoreProvider({
      getAccessToken: async () => 'token',
      api: {
        postResponse: async (response, ctx) =>
          response.status === 401 ? ctx.retry() : response,
      },
    });
    const request = vi
      .fn()
      .mockResolvedValueOnce(respond(401))
      .mockResolvedValueOnce(respond(200, '[]'));

    const blob = await fetchRawHistory(parameters, request);

    expect(await blob.text()).toBe('[]');
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('throws a RawHistoryError with the status when the request is refused', async () => {
    const request = vi.fn(async () => respond(403, '{"message":"denied"}'));

    const error = await fetchRawHistory(parameters, request).catch((e) => e);

    expect(error).toBeInstanceOf(RawHistoryError);
    expect(error.status).toBe(403);
  });
});
