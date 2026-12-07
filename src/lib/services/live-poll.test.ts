import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type MockedFunction,
  vi,
} from 'vitest';

import { handleUnauthorizedOrForbiddenError } from '$lib/utilities/handle-error';

import { runLivePoll } from './live-poll';

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

vi.mock('$lib/utilities/handle-error', () => ({
  handleUnauthorizedOrForbiddenError: vi.fn(),
}));

vi.mock('$lib/utilities/request-from-api', () => ({
  requestFromAPI: vi.fn(),
}));

let requestFromAPI: MockedFunction<
  (route: string, opts: Record<string, unknown>) => Promise<unknown>
>;

beforeEach(async () => {
  const mod = await import('$lib/utilities/request-from-api');
  requestFromAPI = mod.requestFromAPI as typeof requestFromAPI;
});

afterEach(() => {
  vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeRawEvent(id: number) {
  return {
    eventId: String(id),
    eventTime: '2024-01-01T00:00:00Z',
    eventType: 'ActivityTaskScheduled',
  };
}

function pollResponse(
  eventIds: number[],
  nextPageToken = '',
): Record<string, unknown> {
  return {
    history: { events: eventIds.map(makeRawEvent) },
    nextPageToken,
  };
}

/** Default extra options so tests never block on real delays. */
const FAST = { backoffMs: 0, errorBackoffMs: 0 };

/**
 * Convenience wrapper: runs the poll loop until `responses` are consumed,
 * then aborts. Returns the mocks and the completion promise.
 */
function startPoll(
  responses: Record<string, unknown>[],
  { onEventReturn = true }: { onEventReturn?: boolean } = {},
) {
  const ctrl = new AbortController();
  const onEvent = vi.fn().mockReturnValue(onEventReturn);
  const onNewEvents = vi.fn();

  let callIdx = 0;
  requestFromAPI.mockImplementation(() => {
    const resp = responses[callIdx++];
    if (callIdx >= responses.length) ctrl.abort();
    return Promise.resolve(resp ?? pollResponse([]));
  });

  const done = runLivePoll({
    route: '/api/events',
    runId: 'run-1',
    startToken: 'start-tok',
    signal: ctrl.signal,
    onEvent,
    onNewEvents,
    ...FAST,
  });

  return { ctrl, onEvent, onNewEvents, done };
}

// ---------------------------------------------------------------------------
// waitNewEvent parameter — the long-poll contract
// ---------------------------------------------------------------------------

describe('runLivePoll — waitNewEvent long-poll', () => {
  it('sends waitNewEvent=true on every request', async () => {
    const ctrl = new AbortController();
    requestFromAPI.mockImplementationOnce(() => {
      ctrl.abort();
      return Promise.resolve(pollResponse([]));
    });

    await runLivePoll({
      route: '/api/events',
      runId: 'run-1',
      startToken: '',
      signal: ctrl.signal,
      onEvent: vi.fn().mockReturnValue(false),
      onNewEvents: vi.fn(),
      ...FAST,
    });

    expect(requestFromAPI).toHaveBeenCalledWith(
      '/api/events',
      expect.objectContaining({
        params: expect.objectContaining({ waitNewEvent: 'true' }),
      }),
    );
  });

  it('passes runId as execution.runId param', async () => {
    const ctrl = new AbortController();
    requestFromAPI.mockImplementationOnce(() => {
      ctrl.abort();
      return Promise.resolve(pollResponse([]));
    });

    await runLivePoll({
      route: '/api/events',
      runId: 'my-run-id',
      startToken: '',
      signal: ctrl.signal,
      onEvent: vi.fn().mockReturnValue(false),
      onNewEvents: vi.fn(),
      ...FAST,
    });

    expect(requestFromAPI).toHaveBeenCalledWith(
      '/api/events',
      expect.objectContaining({
        params: expect.objectContaining({ 'execution.runId': 'my-run-id' }),
      }),
    );
  });

  it('uses startToken as the initial cursor (token param)', async () => {
    const ctrl = new AbortController();
    requestFromAPI.mockImplementationOnce(() => {
      ctrl.abort();
      return Promise.resolve(pollResponse([]));
    });

    await runLivePoll({
      route: '/api/events',
      runId: 'run-1',
      startToken: 'initial-cursor',
      signal: ctrl.signal,
      onEvent: vi.fn().mockReturnValue(false),
      onNewEvents: vi.fn(),
      ...FAST,
    });

    expect(requestFromAPI).toHaveBeenCalledWith(
      '/api/events',
      expect.objectContaining({ token: 'initial-cursor' }),
    );
  });

  it('sends token=undefined (not empty string) when startToken is empty', async () => {
    const ctrl = new AbortController();
    requestFromAPI.mockImplementationOnce(() => {
      ctrl.abort();
      return Promise.resolve(pollResponse([]));
    });

    await runLivePoll({
      route: '/api/events',
      runId: 'run-1',
      startToken: '',
      signal: ctrl.signal,
      onEvent: vi.fn().mockReturnValue(false),
      onNewEvents: vi.fn(),
      ...FAST,
    });

    // Empty string must become undefined so the API doesn't receive "token="
    expect(requestFromAPI).toHaveBeenCalledWith(
      '/api/events',
      expect.objectContaining({ token: undefined }),
    );
  });
});

// ---------------------------------------------------------------------------
// Event delivery
// ---------------------------------------------------------------------------

describe('runLivePoll — callback failures', () => {
  it.each<{
    callback: 'onEvent' | 'onNewEvents' | 'onToken';
    nextPageToken: string;
  }>([
    { callback: 'onEvent', nextPageToken: 'next-token' },
    { callback: 'onNewEvents', nextPageToken: 'next-token' },
    { callback: 'onToken', nextPageToken: 'next-token' },
    { callback: 'onToken', nextPageToken: '' },
  ])(
    'rejects without retrying when $callback throws (token: "$nextPageToken")',
    async ({ callback, nextPageToken }) => {
      const ctrl = new AbortController();
      const failure = new Error('processing failed');
      const callbacks = {
        onEvent: vi.fn(() => true),
        onNewEvents: vi.fn(),
        onToken: vi.fn(),
      };
      callbacks[callback].mockImplementation(() => {
        throw failure;
      });
      requestFromAPI
        .mockResolvedValueOnce(pollResponse([1], nextPageToken))
        .mockImplementation(() => {
          ctrl.abort();
          return Promise.resolve(pollResponse([]));
        });

      await expect(
        runLivePoll({
          route: '/api/events',
          runId: 'run-1',
          startToken: 'start-tok',
          signal: ctrl.signal,
          ...callbacks,
          ...FAST,
        }),
      ).rejects.toBe(failure);
      expect(requestFromAPI).toHaveBeenCalledTimes(1);
      expect(ctrl.signal.aborted).toBe(false);
    },
  );
});

describe('runLivePoll — event delivery', () => {
  it('calls onEvent for each event in the response', async () => {
    const { onEvent, done } = startPoll([pollResponse([1, 2, 3])]);
    await done;
    expect(onEvent).toHaveBeenCalledTimes(3);
    expect(onEvent).toHaveBeenNthCalledWith(1, makeRawEvent(1));
    expect(onEvent).toHaveBeenNthCalledWith(2, makeRawEvent(2));
    expect(onEvent).toHaveBeenNthCalledWith(3, makeRawEvent(3));
  });

  it('calls onNewEvents once when at least one event is new', async () => {
    const { onNewEvents, done } = startPoll([pollResponse([1, 2])], {
      onEventReturn: true,
    });
    await done;
    expect(onNewEvents).toHaveBeenCalledTimes(1);
  });

  it('does NOT call onNewEvents when all events are duplicates', async () => {
    const { onNewEvents, done } = startPoll([pollResponse([1, 2])], {
      onEventReturn: false,
    });
    await done;
    expect(onNewEvents).not.toHaveBeenCalled();
  });

  it('does NOT call onNewEvents when response has no events', async () => {
    const { onNewEvents, done } = startPoll([pollResponse([])]);
    await done;
    expect(onNewEvents).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Token threading — correct cursor is passed on every request
// ---------------------------------------------------------------------------

describe('runLivePoll — nextPageToken threading', () => {
  it('follows nextPageToken immediately without delay', async () => {
    const ctrl = new AbortController();
    const onNewEvents = vi.fn();
    let callIdx = 0;
    const responses = [
      pollResponse([1, 2], 'page-2-tok'),
      pollResponse([3, 4]),
    ];
    requestFromAPI.mockImplementation(() => {
      const resp = responses[callIdx++];
      if (callIdx >= responses.length) ctrl.abort();
      return Promise.resolve(resp);
    });

    await runLivePoll({
      route: '/api/events',
      runId: 'run-1',
      startToken: '',
      signal: ctrl.signal,
      onEvent: vi.fn().mockReturnValue(true),
      onNewEvents,
      ...FAST,
    });

    expect(requestFromAPI).toHaveBeenCalledTimes(2);
    // Second call must carry the nextPageToken from the first response.
    expect(requestFromAPI).toHaveBeenNthCalledWith(
      2,
      '/api/events',
      expect.objectContaining({ token: 'page-2-tok' }),
    );
  });

  it('resets token to undefined after a response with no nextPageToken', async () => {
    const ctrl = new AbortController();
    let callIdx = 0;
    const responses = [
      pollResponse([1], ''), // delivers events, no nextPageToken → reset token
      pollResponse([2]), // second iteration
    ];
    requestFromAPI.mockImplementation(() => {
      const resp = responses[callIdx++];
      if (callIdx >= responses.length) ctrl.abort();
      return Promise.resolve(resp);
    });

    await runLivePoll({
      route: '/api/events',
      runId: 'run-1',
      startToken: 'initial',
      signal: ctrl.signal,
      onEvent: vi.fn().mockReturnValue(true),
      onNewEvents: vi.fn(),
      ...FAST,
    });

    // After a no-nextPageToken response the frontier resets, so the next
    // request is a fresh long-poll with token=undefined.
    expect(requestFromAPI).toHaveBeenNthCalledWith(
      2,
      '/api/events',
      expect.objectContaining({ token: undefined }),
    );
  });

  it('calls onNewEvents per iteration, not once per event batch', async () => {
    // Two iterations, each delivering new events.
    const ctrl = new AbortController();
    let callIdx = 0;
    const responses = [pollResponse([1]), pollResponse([2])];
    requestFromAPI.mockImplementation(() => {
      const resp = responses[callIdx++];
      if (callIdx >= responses.length) ctrl.abort();
      return Promise.resolve(resp);
    });
    const onNewEvents = vi.fn();

    await runLivePoll({
      route: '/api/events',
      runId: 'run-1',
      startToken: '',
      signal: ctrl.signal,
      onEvent: vi.fn().mockReturnValue(true),
      onNewEvents,
      ...FAST,
    });

    expect(onNewEvents).toHaveBeenCalledTimes(2);
  });
});

// ---------------------------------------------------------------------------
// Back-off behaviour
//
// Tests use backoffMs/errorBackoffMs=0 so delays complete instantly.
// A separate test verifies the DEFAULT delay values are correct.
// ---------------------------------------------------------------------------

describe('runLivePoll — back-off', () => {
  it('retries after a timeout (empty response, no nextPageToken)', async () => {
    // First response: empty (server long-poll timed out). Second: abort.
    const ctrl = new AbortController();
    let callIdx = 0;
    requestFromAPI.mockImplementation(() => {
      callIdx++;
      if (callIdx >= 2) ctrl.abort();
      return Promise.resolve(pollResponse([]));
    });

    await runLivePoll({
      route: '/api/events',
      runId: 'run-1',
      startToken: '',
      signal: ctrl.signal,
      onEvent: vi.fn().mockReturnValue(false),
      onNewEvents: vi.fn(),
      backoffMs: 0,
      errorBackoffMs: 0,
    });

    expect(requestFromAPI).toHaveBeenCalledTimes(2);
  });

  it('does NOT delay when response delivers new events without nextPageToken', async () => {
    // Abort inside onNewEvents so the loop exits right after processing events
    // but before any setTimeout could fire. If backoffMs=999 appears in delays
    // it means the code incorrectly backed off even though events were delivered.
    const delays: number[] = [];
    const originalSetTimeout = globalThis.setTimeout;
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(
      (fn: () => void, delay = 0) => {
        delays.push(delay);
        return originalSetTimeout(fn, 0);
      },
    );

    const ctrl = new AbortController();
    requestFromAPI.mockResolvedValueOnce(pollResponse([1])); // events delivered, no token

    // Abort during onNewEvents — happens before the setTimeout check in the loop.
    const onNewEvents = vi.fn().mockImplementation(() => ctrl.abort());

    await runLivePoll({
      route: '/api/events',
      runId: 'run-1',
      startToken: '',
      signal: ctrl.signal,
      onEvent: vi.fn().mockReturnValue(true),
      onNewEvents,
      backoffMs: 999, // must NOT appear in delays
      errorBackoffMs: 0,
    });

    vi.restoreAllMocks();
    expect(delays).not.toContain(999);
  });

  it('uses the backoffMs value for empty-response delays', async () => {
    const delays: number[] = [];
    const originalSetTimeout = globalThis.setTimeout;
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(
      (fn: () => void, delay = 0) => {
        delays.push(delay);
        return originalSetTimeout(fn, 0);
      },
    );

    const ctrl = new AbortController();
    requestFromAPI
      .mockResolvedValueOnce(pollResponse([])) // empty → backoff
      .mockImplementationOnce(() => {
        ctrl.abort();
        return Promise.resolve(pollResponse([]));
      });

    await runLivePoll({
      route: '/api/events',
      runId: 'run-1',
      startToken: '',
      signal: ctrl.signal,
      onEvent: vi.fn().mockReturnValue(false),
      onNewEvents: vi.fn(),
      backoffMs: 1234, // distinctive value
      errorBackoffMs: 0,
    });

    vi.restoreAllMocks();
    expect(delays).toContain(1234);
  });

  it('uses the errorBackoffMs value on network errors', async () => {
    const delays: number[] = [];
    const originalSetTimeout = globalThis.setTimeout;
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(
      (fn: () => void, delay = 0) => {
        delays.push(delay);
        return originalSetTimeout(fn, 0);
      },
    );

    const ctrl = new AbortController();
    requestFromAPI
      .mockRejectedValueOnce(new Error('network error')) // error → error backoff
      .mockImplementationOnce(() => {
        ctrl.abort();
        return Promise.resolve(pollResponse([]));
      });

    await runLivePoll({
      route: '/api/events',
      runId: 'run-1',
      startToken: '',
      signal: ctrl.signal,
      onEvent: vi.fn().mockReturnValue(false),
      onNewEvents: vi.fn(),
      backoffMs: 0,
      errorBackoffMs: 5678, // distinctive value
    });

    vi.restoreAllMocks();
    expect(delays).toContain(5678);
  });

  it('default backoffMs is 2000 and errorBackoffMs is 5000', () => {
    // Snapshot the defaults via the type default values — no async needed.
    // We verify by spying on setTimeout with actual defaults.
    const delays: number[] = [];
    const originalSetTimeout = globalThis.setTimeout;
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(
      (fn: () => void, delay = 0) => {
        delays.push(delay);
        return originalSetTimeout(fn, 0);
      },
    );

    const ctrl = new AbortController();
    let callIdx = 0;
    requestFromAPI.mockImplementation(async () => {
      callIdx++;
      if (callIdx === 1) return pollResponse([]); // empty → 2000 ms backoff
      if (callIdx === 2) throw new Error('net'); // error → 5000 ms backoff
      ctrl.abort();
      return pollResponse([]);
    });

    const done = runLivePoll({
      route: '/api/events',
      runId: 'run-1',
      startToken: '',
      signal: ctrl.signal,
      onEvent: vi.fn().mockReturnValue(false),
      onNewEvents: vi.fn(),
      // No backoffMs / errorBackoffMs → use defaults
    });

    return done.then(() => {
      vi.restoreAllMocks();
      expect(delays).toContain(2000);
      expect(delays).toContain(5000);
    });
  });
});

describe('runLivePoll — request errors', () => {
  const networkError = (statusCode: number) => ({
    statusCode,
    statusText: 'Request failed',
    response: new Response(null, { status: statusCode }),
  });

  it('delegates request errors to auth handling and rethrows them', async () => {
    const ctrl = new AbortController();
    requestFromAPI.mockImplementationOnce(() => {
      ctrl.abort();
      return Promise.resolve(pollResponse([]));
    });

    await runLivePoll({
      route: '/api/events',
      runId: 'run-1',
      startToken: '',
      signal: ctrl.signal,
      onEvent: vi.fn(),
      ...FAST,
    });

    const { handleError } = requestFromAPI.mock.calls[0][1] as {
      handleError: (error: unknown) => void;
    };
    const error = networkError(403);
    expect(() => handleError(error)).toThrow();
    expect(handleUnauthorizedOrForbiddenError).toHaveBeenCalledWith(error);
  });

  it('rejects on a non-retryable error response', async () => {
    const error = networkError(404);
    requestFromAPI.mockRejectedValueOnce(error);

    await expect(
      runLivePoll({
        route: '/api/events',
        runId: 'run-1',
        startToken: '',
        signal: new AbortController().signal,
        onEvent: vi.fn(),
        ...FAST,
      }),
    ).rejects.toBe(error);
    expect(requestFromAPI).toHaveBeenCalledTimes(1);
  });

  it.each([408, 429, 503])('retries a %s error response', async (status) => {
    const ctrl = new AbortController();
    requestFromAPI
      .mockRejectedValueOnce(networkError(status))
      .mockImplementationOnce(() => {
        ctrl.abort();
        return Promise.resolve(pollResponse([]));
      });

    await runLivePoll({
      route: '/api/events',
      runId: 'run-1',
      startToken: '',
      signal: ctrl.signal,
      onEvent: vi.fn(),
      ...FAST,
    });

    expect(requestFromAPI).toHaveBeenCalledTimes(2);
  });

  it('rejects a retryable error when shouldRetryError returns false', async () => {
    const error = networkError(503);
    requestFromAPI.mockRejectedValueOnce(error);

    await expect(
      runLivePoll({
        route: '/api/events',
        runId: 'run-1',
        startToken: '',
        signal: new AbortController().signal,
        onEvent: vi.fn(),
        shouldRetryError: () => false,
        ...FAST,
      }),
    ).rejects.toBe(error);
    expect(requestFromAPI).toHaveBeenCalledTimes(1);
  });

  it('passes shouldRetryError the consecutive error count, reset by a success', async () => {
    const error = networkError(503);
    const ctrl = new AbortController();
    const shouldRetryError = vi.fn(() => true);
    requestFromAPI
      .mockRejectedValueOnce(error)
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce(pollResponse([1]))
      .mockRejectedValueOnce(error)
      .mockImplementationOnce(() => {
        ctrl.abort();
        return Promise.resolve(pollResponse([]));
      });

    await runLivePoll({
      route: '/api/events',
      runId: 'run-1',
      startToken: '',
      signal: ctrl.signal,
      onEvent: vi.fn(),
      shouldRetryError,
      ...FAST,
    });

    expect(shouldRetryError.mock.calls).toEqual([[1], [2], [1]]);
  });
});

// ---------------------------------------------------------------------------
// Abort / cleanup
// ---------------------------------------------------------------------------

describe('runLivePoll — abort', () => {
  it('exits immediately when signal is pre-aborted', async () => {
    const ctrl = new AbortController();
    ctrl.abort();

    await runLivePoll({
      route: '/api/events',
      runId: 'run-1',
      startToken: '',
      signal: ctrl.signal,
      onEvent: vi.fn(),
      onNewEvents: vi.fn(),
      ...FAST,
    });

    expect(requestFromAPI).not.toHaveBeenCalled();
  });

  it('does not retry after error when signal was aborted during request', async () => {
    const ctrl = new AbortController();
    requestFromAPI.mockImplementationOnce(() => {
      ctrl.abort();
      return Promise.reject(new Error('aborted'));
    });

    await runLivePoll({
      route: '/api/events',
      runId: 'run-1',
      startToken: '',
      signal: ctrl.signal,
      onEvent: vi.fn(),
      onNewEvents: vi.fn(),
      errorBackoffMs: 0,
      backoffMs: 0,
    });

    // Abort suppresses the error-backoff delay and exits the loop.
    expect(requestFromAPI).toHaveBeenCalledTimes(1);
  });
});

describe('runLivePoll — pause/resume cursor', () => {
  it('does not publish a cursor when aborted before any request', async () => {
    const ctrl = new AbortController();
    const onToken = vi.fn();
    ctrl.abort();

    await runLivePoll({
      route: '/api/events',
      runId: 'run-1',
      startToken: '',
      signal: ctrl.signal,
      onEvent: vi.fn(),
      onNewEvents: vi.fn(),
      onToken,
      ...FAST,
    });

    expect(onToken).not.toHaveBeenCalled();
    expect(requestFromAPI).not.toHaveBeenCalled();
  });

  it('publishes an empty cursor when a response has no nextPageToken', async () => {
    const ctrl = new AbortController();
    const onToken = vi.fn();
    requestFromAPI.mockImplementationOnce(() => {
      ctrl.abort();
      return Promise.resolve(pollResponse([]));
    });

    await runLivePoll({
      route: '/api/events',
      runId: 'run-1',
      startToken: 'resume-tok',
      signal: ctrl.signal,
      onEvent: vi.fn(),
      onNewEvents: vi.fn(),
      onToken,
      ...FAST,
    });

    expect(requestFromAPI.mock.calls[0]?.[1]?.token).toBe('resume-tok');
    expect(onToken).toHaveBeenCalledExactlyOnceWith('');
  });

  it('publishes successive cursors and resets at the frontier', async () => {
    const ctrl = new AbortController();
    const onToken = vi.fn();
    requestFromAPI.mockImplementationOnce(() =>
      Promise.resolve(pollResponse([], 'page-2-tok')),
    );

    requestFromAPI.mockImplementationOnce(() => {
      ctrl.abort();
      return Promise.resolve(pollResponse([]));
    });

    await runLivePoll({
      route: '/api/events',
      runId: 'run-1',
      startToken: '',
      signal: ctrl.signal,
      onEvent: vi.fn(),
      onNewEvents: vi.fn(),
      onToken,
      ...FAST,
    });

    expect(onToken).toHaveBeenCalledTimes(2);
    expect(onToken).toHaveBeenNthCalledWith(1, 'page-2-tok');
    expect(onToken).toHaveBeenNthCalledWith(2, '');
    expect(requestFromAPI.mock.calls[1]?.[1]?.token).toBe('page-2-tok');
  });

  it('can be resumed from the onToken cursor without re-fetching old events', async () => {
    const ctrl1 = new AbortController();
    let resumeToken = '';
    requestFromAPI
      .mockImplementationOnce(() => Promise.resolve(pollResponse([1], 'tok-a')))
      .mockImplementationOnce(() => {
        ctrl1.abort();
        return Promise.resolve(pollResponse([2], 'tok-b'));
      });

    await runLivePoll({
      route: '/api/events',
      runId: 'run-1',
      startToken: '',
      signal: ctrl1.signal,
      onToken: (token) => {
        resumeToken = token;
      },
      onEvent: vi.fn().mockReturnValue(true),
      onNewEvents: vi.fn(),
      ...FAST,
    });

    expect(resumeToken).toBe('tok-b');

    const ctrl2 = new AbortController();
    requestFromAPI.mockImplementationOnce(() => {
      ctrl2.abort();
      return Promise.resolve(pollResponse([3]));
    });

    const onEvent2 = vi.fn().mockReturnValue(true);
    await runLivePoll({
      route: '/api/events',
      runId: 'run-1',
      startToken: resumeToken,
      signal: ctrl2.signal,
      onEvent: onEvent2,
      onNewEvents: vi.fn(),
      ...FAST,
    });

    const secondCallToken = requestFromAPI.mock.calls[2]?.[1]?.token;
    expect(secondCallToken).toBe('tok-b');
    expect(onEvent2).toHaveBeenCalledTimes(1);
    expect(onEvent2.mock.calls[0][0].eventId).toBe('3');
  });
});

// ---------------------------------------------------------------------------
// Workflow close — the loop stops once the run has closed
// ---------------------------------------------------------------------------

describe('runLivePoll — workflow close', () => {
  const closedResponse = () => ({
    history: {
      events: [
        makeRawEvent(1),
        {
          ...makeRawEvent(2),
          eventType: 'WorkflowExecutionCompleted',
          workflowExecutionCompletedEventAttributes: {},
        },
      ],
    },
  });

  function pollUntilClosed(onEventReturn: boolean) {
    const ctrl = new AbortController();
    const onEvent = vi.fn().mockReturnValue(onEventReturn);
    const onNewEvents = vi.fn();
    requestFromAPI
      .mockResolvedValueOnce(closedResponse())
      .mockResolvedValue(pollResponse([]));

    const done = runLivePoll({
      route: '/api/events',
      runId: 'run-1',
      startToken: '',
      signal: ctrl.signal,
      onEvent,
      onNewEvents,
      ...FAST,
    });

    return { ctrl, onEvent, onNewEvents, done };
  }

  it('stops on its own after delivering the close event', async () => {
    const { ctrl, onEvent, onNewEvents, done } = pollUntilClosed(true);
    await done;
    expect(requestFromAPI).toHaveBeenCalledTimes(1);
    expect(onEvent).toHaveBeenCalledTimes(2);
    expect(onNewEvents).toHaveBeenCalledTimes(1);
    expect(ctrl.signal.aborted).toBe(false);
  });

  it('stops when the close event was already delivered', async () => {
    const { onNewEvents, done } = pollUntilClosed(false);
    await done;
    expect(requestFromAPI).toHaveBeenCalledTimes(1);
    expect(onNewEvents).not.toHaveBeenCalled();
  });

  it('keeps polling after events that do not close the workflow', async () => {
    const { done } = startPoll([pollResponse([1]), pollResponse([2])]);
    await done;
    expect(requestFromAPI).toHaveBeenCalledTimes(2);
  });
});
