import { afterEach, describe, expect, it, vi } from 'vitest';

import { handleError } from '$lib/utilities/handle-error';

import { fetchRawEvents } from './events-service';

vi.mock('$lib/utilities/handle-error', async (importOriginal) => ({
  ...(await importOriginal<typeof import('$lib/utilities/handle-error')>()),
  handleError: vi.fn(),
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

  it('rejects without the global error handler when a later page fails', async () => {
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
});
