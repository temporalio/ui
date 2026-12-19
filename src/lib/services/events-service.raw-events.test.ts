import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  handleError,
  handleUnauthorizedOrForbiddenError,
} from '$lib/utilities/handle-error';

import { fetchRawEvents } from './events-service';

vi.mock('$lib/utilities/handle-error', async (importOriginal) => ({
  ...(await importOriginal<typeof import('$lib/utilities/handle-error')>()),
  handleError: vi.fn(),
  handleUnauthorizedOrForbiddenError: vi.fn(),
}));

const parameters = {
  namespace: 'default',
  workflowId: 'workflow',
  runId: 'run-1',
  sort: 'ascending',
} as const;

const respond = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    statusText: `status ${status}`,
  });

describe('fetchRawEvents', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('rejects with the API error instead of reporting it globally when a later page fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          respond(200, { history: { events: [] }, nextPageToken: 'page-2' }),
        )
        .mockResolvedValueOnce(respond(503, { message: 'unavailable' })),
    );

    await expect(fetchRawEvents(parameters)).rejects.toMatchObject({
      statusCode: 503,
    });
    expect(handleError).not.toHaveBeenCalled();
  });

  it.each([401, 403])(
    'hands a %i to the auth error handler and still rejects',
    async (statusCode) => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(respond(statusCode, { message: 'denied' })),
      );

      await expect(fetchRawEvents(parameters)).rejects.toMatchObject({
        statusCode,
      });
      expect(handleUnauthorizedOrForbiddenError).toHaveBeenCalledWith(
        expect.objectContaining({ statusCode }),
      );
    },
  );
});
