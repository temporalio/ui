import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { WorkflowHistoryController } from '$lib/services/workflow-history-controller.svelte';
import type { HistoryEvent } from '$lib/types/events';
import type {
  WorkflowExecution,
  WorkflowExecutionIdentity,
} from '$lib/types/workflows';

import type {
  ChainClient,
  ChainError,
  ControllerCallbacks,
  DescribeParameters,
  RunBarGroup,
} from './types';

import {
  FAILED_REFRESH_RETRY_INTERVAL_MS,
  REFRESH_INTERVAL_MS,
  WorkflowExecutionChain,
} from './workflow-execution-chain.svelte';

const NAMESPACE = 'default';
const WORKFLOW_ID = 'chain-workflow';

const networkError = (statusCode: number) => ({
  statusCode,
  statusText: String(statusCode),
  response: {} as Response,
});

class FakeController {
  error: unknown = null;
  closeEvent: HistoryEvent | null = null;
  phase: { kind: 'idle' | 'live' | 'complete' | 'failed' } = { kind: 'idle' };
  history = {
    lazyGroupsWithoutWorkflowTasks: [] as RunBarGroup[],
    sdkInfo: { sdk: '', version: '' },
  };
  updateWorkflow = vi.fn();
  dispose = vi.fn();
  private _finishLoad: ((error?: unknown) => void) | null = null;

  load = vi.fn((): Promise<void> => this._loadHistory());
  retry = vi.fn((): Promise<void> => this._loadHistory());

  constructor(
    readonly identity: WorkflowExecutionIdentity,
    private readonly _callbacks: ControllerCallbacks,
    private readonly _server: FakeServer,
  ) {}

  get loading(): boolean {
    return this._finishLoad !== null;
  }

  close(closeEvent: HistoryEvent): void {
    this.closeEvent = closeEvent;
    this.phase = { kind: 'complete' };
    this._callbacks.onClose(closeEvent);
  }

  firstEvent(): void {
    this._callbacks.onFirstEvent();
  }

  failLivePoll(error: ChainError): void {
    this.error = error;
    this._callbacks.onLivePollError(error);
  }

  finishLoad(error?: unknown): void {
    this._finishLoad?.(error);
  }

  private _loadHistory(): Promise<void> {
    this.error = null;
    if (this._server.firstEventOnLoad) {
      this._callbacks.onFirstEvent();
    }
    if (!this._server.holdLoads) {
      this._settle(this._server.loadErrors.get(this.identity.runId));
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      this._finishLoad = (error) => {
        this._finishLoad = null;
        this._settle(error);
        resolve();
      };
    });
  }

  private _settle(error: unknown): void {
    this.error = error ?? null;
    if (this.error) {
      this.phase = { kind: 'failed' };
      return;
    }
    this.closeEvent ??=
      this._server.closeEvents.get(this.identity.runId) ?? null;
    const isRunning = this._server.runs.get(this.identity.runId)?.workflow
      .isRunning;
    this.phase = { kind: isRunning && !this.closeEvent ? 'live' : 'complete' };
  }
}

type FakeRun = {
  workflow: WorkflowExecution;
  startedEvent: HistoryEvent;
  closeEvent?: HistoryEvent;
};

const makeWorkflow = (
  runId: string,
  {
    firstRunId,
    isRunning = false,
    isPaused = false,
    startTime,
  }: {
    firstRunId?: string;
    isRunning?: boolean;
    isPaused?: boolean;
    startTime?: string;
  } = {},
): WorkflowExecution =>
  ({
    id: WORKFLOW_ID,
    runId,
    firstRunId,
    isRunning,
    isPaused,
    startTime,
    status: isPaused ? 'Paused' : isRunning ? 'Running' : 'Completed',
  }) as WorkflowExecution;

const makeStartedEvent = ({
  predecessor = '',
  firstExecutionRunId,
  originalExecutionRunId,
}: {
  predecessor?: string;
  firstExecutionRunId: string;
  originalExecutionRunId?: string;
}): HistoryEvent =>
  ({
    eventId: '1',
    eventType: 'WorkflowExecutionStarted',
    workflowExecutionStartedEventAttributes: {
      continuedExecutionRunId: predecessor,
      firstExecutionRunId,
      originalExecutionRunId,
    },
  }) as unknown as HistoryEvent;

const makeCloseEvent = (
  eventType: string,
  attributesKey: string,
  newExecutionRunId = '',
): HistoryEvent =>
  ({
    eventId: '10',
    eventType,
    [attributesKey]: { newExecutionRunId },
  }) as unknown as HistoryEvent;

const completed = (successor?: string) =>
  makeCloseEvent(
    'WorkflowExecutionCompleted',
    'workflowExecutionCompletedEventAttributes',
    successor,
  );

class FakeServer {
  runs = new Map<string, FakeRun>();
  errors = new Map<string, unknown>();
  currentRunId = '';
  controllers = new Map<string, FakeController>();
  holdLoads = false;
  firstEventOnLoad = false;
  loadErrors = new Map<string, unknown>();
  closeEvents = new Map<string, HistoryEvent>();

  describe = vi.fn(
    async (
      { runId }: DescribeParameters,
      _signal?: AbortSignal,
    ): Promise<WorkflowExecution> => {
      const id = runId ?? this.currentRunId;
      const error = this.errors.get(runId ? `describe:${id}` : 'current');
      if (error) {
        throw error;
      }
      const run = this.runs.get(id);
      if (!run) {
        throw networkError(404);
      }
      return run.workflow;
    },
  );

  fetchStartedEvent = vi.fn(
    async ({ runId }: WorkflowExecutionIdentity): Promise<HistoryEvent> => {
      const error = this.errors.get(`started:${runId}`);
      if (error) {
        throw error;
      }
      const run = this.runs.get(runId);
      if (!run) {
        throw networkError(404);
      }
      return run.startedEvent;
    },
  );

  fetchCloseEvent = vi.fn(
    async ({ runId }: WorkflowExecutionIdentity): Promise<HistoryEvent> => {
      const error = this.errors.get(`close:${runId}`);
      if (error) {
        throw error;
      }
      const closeEvent = this.runs.get(runId)?.closeEvent;
      if (!closeEvent) {
        throw networkError(404);
      }
      return closeEvent;
    },
  );

  createController = vi.fn(
    (identity: WorkflowExecutionIdentity, callbacks: ControllerCallbacks) => {
      const controller = new FakeController(identity, callbacks, this);
      this.controllers.set(identity.runId, controller);
      return controller as unknown as WorkflowHistoryController;
    },
  );

  get client(): ChainClient {
    return {
      describe: this.describe,
      fetchStartedEvent: this.fetchStartedEvent,
      fetchCloseEvent: this.fetchCloseEvent,
      createController: this.createController,
    };
  }

  addChain(
    runIds: string[],
    {
      openLatest = true,
      legacy = false,
    }: { openLatest?: boolean; legacy?: boolean } = {},
  ): void {
    const [firstRunId] = runIds;
    runIds.forEach((runId, index) => {
      const isLatest = index === runIds.length - 1;
      this.runs.set(runId, {
        workflow: makeWorkflow(runId, {
          firstRunId: legacy ? undefined : firstRunId,
          isRunning: isLatest && openLatest,
          startTime: hoursIn(index),
        }),
        startedEvent: makeStartedEvent({
          predecessor: runIds[index - 1],
          firstExecutionRunId: firstRunId,
          originalExecutionRunId: runId,
        }),
      });
    });
    this.currentRunId = runIds[runIds.length - 1];
  }

  /**
   * Resets `baseRunId` the way the server does: the base is terminated and
   * points at the new Run, and the new Run's Started event is a copy of the
   * base's, so it continues from the base's predecessor and keeps the base's
   * `originalExecutionRunId`.
   */
  reset(baseRunId: string, newRunId: string): void {
    const base = this.runs.get(baseRunId)!;
    const {
      continuedExecutionRunId,
      firstExecutionRunId,
      originalExecutionRunId,
    } = base.startedEvent.workflowExecutionStartedEventAttributes!;
    this.runs.set(baseRunId, {
      ...base,
      workflow: {
        ...base.workflow,
        isRunning: false,
        status: 'Terminated',
        workflowExtendedInfo: { resetRunId: newRunId },
      } as WorkflowExecution,
    });
    this.runs.set(newRunId, {
      workflow: makeWorkflow(newRunId, {
        firstRunId: base.workflow.firstRunId,
        isRunning: true,
      }),
      startedEvent: makeStartedEvent({
        predecessor: continuedExecutionRunId ?? '',
        firstExecutionRunId: firstExecutionRunId!,
        originalExecutionRunId: originalExecutionRunId || baseRunId,
      }),
    });
    this.currentRunId = newRunId;
  }

  describeCalls(runId: string): number {
    return this.describe.mock.calls.filter(
      ([parameters]) => parameters.runId === runId,
    ).length;
  }
}

const hoursIn = (hours: number) =>
  new Date(Date.UTC(2024, 0, 1) + hours * 3_600_000).toISOString();

const runIds = (count: number, prefix = 'run') =>
  Array.from({ length: count }, (_, index) => `${prefix}-${index + 1}`);

const settle = async () => {
  for (let i = 0; i < 20; i++) {
    await vi.advanceTimersByTimeAsync(1);
  }
};

const createChain = (server: FakeServer, firstRunId = 'run-1') =>
  new WorkflowExecutionChain(
    { namespace: NAMESPACE, workflowId: WORKFLOW_ID, firstRunId },
    server.client,
  );

const loadChain = async (server: FakeServer, firstRunId = 'run-1') => {
  const chain = createChain(server, firstRunId);
  const loading = chain.load();
  await settle();
  await loading;
  await settle();
  return chain;
};

const chainRunIds = (chain: WorkflowExecutionChain) =>
  chain.runs.map((run) => run.runId);

describe('WorkflowExecutionChain', () => {
  let chains: WorkflowExecutionChain[] = [];
  let server: FakeServer;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    server = new FakeServer();
    chains = [];
  });

  afterEach(() => {
    for (const chain of chains) {
      chain.dispose();
    }
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const track = (chain: WorkflowExecutionChain) => {
    chains.push(chain);
    return chain;
  };

  describe('identity', () => {
    it.each([
      { namespace: '', workflowId: WORKFLOW_ID, firstRunId: 'run-1' },
      { namespace: NAMESPACE, workflowId: '', firstRunId: 'run-1' },
      { namespace: NAMESPACE, workflowId: WORKFLOW_ID, firstRunId: '' },
      {
        namespace: NAMESPACE,
        workflowId: WORKFLOW_ID,
        firstRunId: undefined as unknown as string,
      },
    ])('throws when a field is missing: %o', (identity) => {
      expect(() => new WorkflowExecutionChain(identity, server.client)).toThrow(
        /requires a namespace, Workflow ID, and first Run ID/,
      );
    });

    it('keeps its own copy of the identity', () => {
      const identity = {
        namespace: NAMESPACE,
        workflowId: WORKFLOW_ID,
        firstRunId: 'run-1',
      };
      const chain = track(new WorkflowExecutionChain(identity, server.client));
      identity.firstRunId = 'changed';

      expect(chain.identity.firstRunId).toBe('run-1');
    });
  });

  describe('load', () => {
    it('starts in the loading state', () => {
      server.addChain(['run-1']);
      const chain = track(createChain(server));

      expect(chain.status).toBe('loading');
      expect(chain.firstRun).toEqual({ status: 'loading' });
      expect(chain.latestRunId).toBeNull();
    });

    it('resolves with no redirect when the route names this chain', async () => {
      server.addChain(['run-1', 'run-2']);
      const chain = track(createChain(server));

      await expect(chain.load()).resolves.toEqual({ redirectFirstRunId: null });
    });

    it('loads a chain whose current Run is its first Run', async () => {
      server.addChain(['run-1']);
      const chain = track(await loadChain(server));

      expect(chain.status).toBe('ready');
      expect(chainRunIds(chain)).toEqual(['run-1']);
      expect(chain.latestRunId).toBe('run-1');
      expect(chain.boundary).toBe('chainStart');
      expect(server.controllers.get('run-1')?.load).toHaveBeenCalledWith(
        server.runs.get('run-1')?.workflow,
      );
    });

    it('describes the current Run and the first Run in parallel', async () => {
      server.addChain(['run-1', 'run-2']);
      const chain = track(createChain(server));
      void chain.load();

      expect(server.describe).toHaveBeenCalledTimes(2);
      expect(server.describe).toHaveBeenCalledWith(
        { namespace: NAMESPACE, workflowId: WORKFLOW_ID },
        expect.any(AbortSignal),
      );
      expect(server.describe).toHaveBeenCalledWith(
        { namespace: NAMESPACE, workflowId: WORKFLOW_ID, runId: 'run-1' },
        expect.any(AbortSignal),
      );
      await settle();
    });

    it('loads mid-chain and walks back to the chain start', async () => {
      server.addChain(runIds(3));
      const chain = track(await loadChain(server));

      expect(chainRunIds(chain)).toEqual(['run-1', 'run-2', 'run-3']);
      expect(chain.latestRunId).toBe('run-3');
      expect(chain.boundary).toBe('chainStart');
      expect(server.createController).toHaveBeenNthCalledWith(
        1,
        { namespace: NAMESPACE, workflowId: WORKFLOW_ID, runId: 'run-3' },
        {
          onClose: expect.any(Function),
          onFirstEvent: expect.any(Function),
          onLivePollError: expect.any(Function),
        },
      );
    });

    it('falls back to the Started event on servers older than 1.25', async () => {
      server.addChain(runIds(3), { legacy: true });
      const chain = track(await loadChain(server));

      expect(chain.status).toBe('ready');
      expect(chainRunIds(chain)).toEqual(['run-1', 'run-2', 'run-3']);
      expect(server.fetchStartedEvent).toHaveBeenCalledWith(
        { namespace: NAMESPACE, workflowId: WORKFLOW_ID, runId: 'run-3' },
        expect.any(AbortSignal),
      );
    });

    it('is closed when the current Run is already closed', async () => {
      server.addChain(runIds(2), { openLatest: false });
      const chain = track(await loadChain(server));

      expect(chain.status).toBe('closed');
      expect(chainRunIds(chain)).toEqual(['run-1', 'run-2']);
    });
  });

  describe('describe-current failing on load', () => {
    it('sets the page error on a 404 without retrying', async () => {
      server.addChain(['run-1']);
      server.errors.set('current', networkError(404));
      const chain = track(await loadChain(server));

      expect(chain.resolution).toMatchObject({
        kind: 'failed',
        error: { statusCode: 404 },
      });
      expect(chain.status).toBe('loading');
      expect(chain.runs).toEqual([]);
      expect(
        server.describe.mock.calls.filter(([{ runId }]) => !runId),
      ).toHaveLength(1);
    });

    it('sets the page error after retrying a 5xx', async () => {
      server.addChain(['run-1']);
      server.errors.set('current', networkError(503));
      const chain = track(await loadChain(server));

      expect(chain.resolution).toMatchObject({
        kind: 'failed',
        error: { statusCode: 503 },
      });
      expect(chain.runs).toEqual([]);
      expect(
        server.describe.mock.calls.filter(([{ runId }]) => !runId),
      ).toHaveLength(4);
    });
  });

  describe('first-Run Describe', () => {
    it('is found', async () => {
      server.addChain(runIds(2));
      const chain = track(await loadChain(server));

      expect(chain.firstRun).toEqual({
        status: 'found',
        workflow: server.runs.get('run-1')?.workflow,
      });
    });

    it('is notFound on a 404', async () => {
      server.addChain(runIds(2));
      server.errors.set('describe:run-1', networkError(404));
      const chain = track(await loadChain(server));

      expect(chain.firstRun).toEqual({ status: 'notFound' });
      expect(chain.status).toBe('ready');
    });

    it('is failed on a non-404 and the page loads normally', async () => {
      server.addChain(['run-1']);
      server.errors.set('describe:run-1', networkError(500));
      const chain = track(await loadChain(server));

      expect(chain.firstRun).toMatchObject({
        status: 'failed',
        error: { statusCode: 500 },
      });
      expect(chain.status).toBe('ready');
      expect(chainRunIds(chain)).toEqual(['run-1']);
    });
  });

  describe('first Run ID mismatch', () => {
    beforeEach(() => {
      server.addChain(['old-1', 'old-2'], { openLatest: false });
      server.addChain(['new-1', 'new-2']);
    });

    it('(a) is a mismatch when the route Run is its own first Run', async () => {
      const chain = track(await loadChain(server, 'old-1'));

      expect(chain.status).toBe('mismatch');
      expect(chain.resolution).toEqual({
        kind: 'mismatch',
        mismatch: { reason: 'workflowIdReused', currentFirstRunId: 'new-1' },
      });
      expect(chain.runs).toEqual([]);
      expect(server.createController).not.toHaveBeenCalled();
    });

    it('(a) reads the route Run first Run ID from its Started event on older servers', async () => {
      server.runs.set('old-1', {
        ...server.runs.get('old-1')!,
        workflow: makeWorkflow('old-1'),
      });
      const chain = track(await loadChain(server, 'old-1'));

      expect(chain.status).toBe('mismatch');
      expect(chain.resolution).toMatchObject({
        mismatch: { reason: 'workflowIdReused' },
      });
    });

    it('(b) redirects when a mid-chain Run ID was given', async () => {
      const chain = track(createChain(server, 'old-2'));

      await expect(chain.load()).resolves.toEqual({
        redirectFirstRunId: 'old-1',
      });
      expect(chain.status).toBe('loading');
      expect(chain.resolution).toEqual({ kind: 'resolving' });
    });

    it('(b) redirects to the current chain for one of its mid-chain Runs', async () => {
      const chain = track(createChain(server, 'new-2'));

      await expect(chain.load()).resolves.toEqual({
        redirectFirstRunId: 'new-1',
      });
    });

    it('(c) shows neutral copy when the route Run is not found', async () => {
      const chain = track(await loadChain(server, 'gone'));

      expect(chain.status).toBe('mismatch');
      expect(chain.resolution).toEqual({
        kind: 'mismatch',
        mismatch: { reason: 'routeChainNotFound', currentFirstRunId: 'new-1' },
      });
      expect(chain.firstRun).toEqual({ status: 'notFound' });
    });

    it('sets the page error when the route Run Describe fails with a non-404', async () => {
      server.errors.set('describe:old-1', networkError(500));
      const chain = track(await loadChain(server, 'old-1'));

      expect(chain.resolution).toMatchObject({
        kind: 'failed',
        error: { statusCode: 500 },
      });
      expect(chain.firstRun.status).toBe('failed');
    });

    it('sets the page error when the route Run Started event fails with a non-404 on older servers', async () => {
      server.runs.set('old-1', {
        ...server.runs.get('old-1')!,
        workflow: makeWorkflow('old-1'),
      });
      server.errors.set('started:old-1', networkError(500));
      const chain = track(await loadChain(server, 'old-1'));

      expect(chain.resolution).toMatchObject({
        kind: 'failed',
        error: { statusCode: 500 },
      });
    });

    it('(c) shows neutral copy when the route Run Started event is not found on older servers', async () => {
      server.runs.set('old-1', {
        ...server.runs.get('old-1')!,
        workflow: makeWorkflow('old-1'),
      });
      server.errors.set('started:old-1', networkError(404));
      const chain = track(await loadChain(server, 'old-1'));

      expect(chain.resolution).toMatchObject({
        mismatch: { reason: 'routeChainNotFound' },
      });
    });
  });

  describe('walk back', () => {
    it('stops after 10 Runs', async () => {
      server.addChain(runIds(15));
      const chain = track(await loadChain(server));

      expect(chainRunIds(chain)).toEqual(runIds(15).slice(5));
      expect(chain.boundary).toBeNull();
      expect(chain.walking).toBe(false);
    });

    it('stops at retention on the first NotFound', async () => {
      server.addChain(runIds(5));
      server.errors.set('describe:run-2', networkError(404));
      const chain = track(await loadChain(server));

      expect(chainRunIds(chain)).toEqual(['run-3', 'run-4', 'run-5']);
      expect(chain.boundary).toBe('retention');
      expect(chain.status).toBe('ready');
    });

    it('stops at retention when the Started event is NotFound', async () => {
      server.addChain(runIds(5));
      server.errors.set('started:run-3', networkError(404));
      const chain = track(await loadChain(server));

      expect(chainRunIds(chain)).toEqual(['run-4', 'run-5']);
      expect(chain.boundary).toBe('retention');
    });

    it('loadOlder walks the next 10', async () => {
      server.addChain(runIds(25));
      const chain = track(await loadChain(server));

      chain.loadOlder();
      await settle();

      expect(chainRunIds(chain)).toEqual(runIds(25).slice(5));
      expect(chain.boundary).toBeNull();

      chain.loadOlder();
      await settle();

      expect(chainRunIds(chain)).toEqual(runIds(25));
      expect(chain.boundary).toBe('chainStart');
    });

    it('loadOlder reports each older Run as it is added', async () => {
      server.addChain(runIds(13));
      const chain = track(await loadChain(server));
      const added = vi.fn();

      await chain.loadOlder(added);

      expect(added.mock.calls).toEqual([['run-3'], ['run-2'], ['run-1']]);
    });

    it('loadOlder keeps reporting older Runs after a failed hop is retried', async () => {
      server.addChain(runIds(13));
      const chain = track(await loadChain(server));
      server.errors.set('describe:run-2', networkError(503));
      const added = vi.fn();

      void chain.loadOlder(added);
      await vi.advanceTimersByTimeAsync(30_000);
      expect(chain.failedOlderRunId).toBe('run-2');

      server.errors.clear();
      chain.retryOlderRun();
      await settle();

      expect(added.mock.calls).toEqual([['run-3'], ['run-2'], ['run-1']]);
    });

    it('loadOlder does nothing once a boundary is reached', async () => {
      server.addChain(runIds(2));
      const chain = track(await loadChain(server));
      const calls = server.describe.mock.calls.length;

      chain.loadOlder();
      await settle();

      expect(server.describe.mock.calls.length).toBe(calls);
    });

    it('loadOlder does nothing while a walk is in flight', async () => {
      server.addChain(runIds(25));
      const chain = track(createChain(server));
      await chain.load();

      expect(chain.walking).toBe(true);
      chain.loadOlder();
      await settle();

      expect(chainRunIds(chain)).toHaveLength(10);
    });
  });

  describe('card loading', () => {
    const controllerIds = () => [...server.controllers.keys()];

    const finishLoad = async (runId: string, error?: unknown) => {
      server.controllers.get(runId)!.finishLoad(error);
      await settle();
    };

    it('starts the Latest Run at once and holds other cards until its first event', async () => {
      server.holdLoads = true;
      server.addChain(runIds(4));
      const chain = track(await loadChain(server));

      expect(controllerIds()).toEqual(['run-4']);
      expect(chain.cardLoads.get('run-4')).toEqual({ status: 'loading' });
      expect(chain.cardLoads.get('run-3')).toEqual({ status: 'queued' });

      server.controllers.get('run-4')!.firstEvent();
      await settle();

      expect(controllerIds()).toEqual(['run-4', 'run-3']);
      expect(chain.cardLoads.get('run-3')).toEqual({ status: 'loading' });
    });

    it('loads the other cards newest first, one at a time', async () => {
      server.holdLoads = true;
      server.addChain(runIds(4));
      const chain = track(await loadChain(server));
      server.controllers.get('run-4')!.firstEvent();
      await settle();

      await finishLoad('run-3');
      expect(controllerIds()).toEqual(['run-4', 'run-3', 'run-2']);
      expect(chain.cardLoads.get('run-3')).toEqual({ status: 'loaded' });

      await finishLoad('run-2');
      expect(controllerIds()).toEqual(['run-4', 'run-3', 'run-2', 'run-1']);
    });

    it('releases the queue when the gating Run settles without events', async () => {
      server.holdLoads = true;
      server.addChain(runIds(3));
      track(await loadChain(server));

      await finishLoad('run-3');

      expect(controllerIds()).toEqual(['run-3', 'run-2']);
    });

    it('never makes hops wait on the queue', async () => {
      server.holdLoads = true;
      server.addChain(runIds(4));
      const chain = track(await loadChain(server));

      expect(chainRunIds(chain)).toEqual(runIds(4));

      server.addChain(runIds(5));
      server.controllers.get('run-4')!.close(completed('run-5'));
      await settle();

      expect(chain.latestRunId).toBe('run-5');
      expect(controllerIds()).toEqual(['run-4', 'run-5']);
    });

    it('gates the queue on the successor after a hand-off', async () => {
      server.holdLoads = true;
      server.addChain(runIds(3));
      track(await loadChain(server));
      server.addChain(runIds(4));
      server.controllers.get('run-3')!.close(completed('run-4'));
      await settle();

      server.controllers.get('run-3')!.firstEvent();
      await settle();
      expect(server.controllers.has('run-2')).toBe(false);

      server.controllers.get('run-4')!.firstEvent();
      await settle();
      expect(server.controllers.has('run-2')).toBe(true);
    });

    it('shows a retryable error once retries are exhausted, leaving other cards running', async () => {
      server.loadErrors.set('run-2', networkError(500));
      server.addChain(runIds(3));
      const chain = track(await loadChain(server));

      const controller = server.controllers.get('run-2')!;
      expect(controller.load).toHaveBeenCalledOnce();
      expect(controller.retry).toHaveBeenCalledTimes(3);
      expect(chain.cardLoads.get('run-2')).toEqual({
        status: 'error',
        error: networkError(500),
        retryable: true,
      });
      expect(chain.cardLoads.get('run-1')).toEqual({ status: 'loaded' });
      expect(chain.cardLoads.get('run-3')).toEqual({ status: 'loaded' });
      expect(chain.status).toBe('ready');
    });

    it('shows NotFound without Retry, and retryCard ignores it', async () => {
      server.loadErrors.set('run-1', networkError(404));
      server.addChain(runIds(2));
      const chain = track(await loadChain(server));

      expect(chain.cardLoads.get('run-1')).toMatchObject({
        status: 'error',
        retryable: false,
      });
      expect(server.controllers.get('run-1')!.load).toHaveBeenCalledTimes(1);

      chain.retryCard('run-1');
      await settle();
      expect(server.controllers.get('run-1')!.load).toHaveBeenCalledTimes(1);
    });

    it('cardLoadOf reads an unknown Run as queued', async () => {
      server.addChain(runIds(2));
      const chain = track(await loadChain(server));

      expect(chain.cardLoadOf('run-2')).toEqual({ status: 'loaded' });
      expect(chain.cardLoadOf('missing')).toEqual({ status: 'queued' });
    });

    it('retryCard restarts the load at the head of the queue', async () => {
      server.holdLoads = true;
      server.addChain(runIds(4));
      const chain = track(await loadChain(server));
      server.controllers.get('run-4')!.firstEvent();
      await settle();

      for (let attempt = 0; attempt < 4; attempt++) {
        await finishLoad('run-3', networkError(500));
      }
      expect(chain.cardLoads.get('run-3')).toMatchObject({ status: 'error' });
      expect(controllerIds()).toEqual(['run-4', 'run-3', 'run-2']);

      chain.retryCard('run-3');
      expect(chain.cardLoads.get('run-3')).toEqual({ status: 'queued' });
      await finishLoad('run-2');

      expect(server.controllers.get('run-3')!.loading).toBe(true);
      expect(server.controllers.get('run-3')!.load).toHaveBeenCalledOnce();
      expect(server.controllers.get('run-3')!.retry).toHaveBeenCalledTimes(4);
      expect(server.controllers.has('run-1')).toBe(false);

      await finishLoad('run-3');
      expect(chain.cardLoads.get('run-3')).toEqual({ status: 'loaded' });
      expect(server.controllers.has('run-1')).toBe(true);
    });

    it('surfaces a terminal live-poll error on a loaded card and resumes history on retry', async () => {
      server.addChain(runIds(2));
      const chain = track(await loadChain(server));
      const controller = server.controllers.get('run-2')!;
      expect(chain.cardLoads.get('run-2')).toEqual({ status: 'loaded' });

      controller.failLivePoll(networkError(403));

      expect(chain.cardLoads.get('run-2')).toEqual({
        status: 'error',
        error: networkError(403),
        retryable: true,
      });

      chain.retryCard('run-2');
      await settle();

      expect(controller.retry).toHaveBeenCalledOnce();
      expect(controller.retry).toHaveBeenCalledWith(
        server.runs.get('run-2')!.workflow,
      );
      expect(controller.load).toHaveBeenCalledOnce();
      expect(chain.cardLoads.get('run-2')).toEqual({ status: 'loaded' });
    });

    it('leaves a live-poll error during the load to the load itself', async () => {
      server.holdLoads = true;
      server.addChain(runIds(2));
      const chain = track(await loadChain(server));
      const controller = server.controllers.get('run-2')!;

      controller.failLivePoll(networkError(403));
      expect(chain.cardLoads.get('run-2')).toEqual({ status: 'loading' });

      await finishLoad('run-2', networkError(403));
      expect(chain.cardLoads.get('run-2')).toMatchObject({ status: 'error' });

      chain.retryCard('run-2');
      await finishLoad('run-2');

      expect(controller.load).toHaveBeenCalledOnce();
      expect(controller.retry).toHaveBeenCalledOnce();
      expect(chain.cardLoads.get('run-2')).toEqual({ status: 'loaded' });
    });

    describe('range loading', () => {
      it('loads range Runs newest first, two at a time, with the Latest Run outside the limit', async () => {
        server.holdLoads = true;
        server.addChain(runIds(8));
        const chain = track(await loadChain(server));

        chain.prioritizeRange(['run-4', 'run-5', 'run-6', 'run-7', 'run-8']);
        await settle();
        expect(controllerIds()).toEqual(['run-8', 'run-7', 'run-6']);

        await finishLoad('run-7');
        expect(controllerIds()).toEqual(['run-8', 'run-7', 'run-6', 'run-5']);

        await finishLoad('run-6');
        expect(controllerIds()).toEqual([
          'run-8',
          'run-7',
          'run-6',
          'run-5',
          'run-4',
        ]);
        expect(chain.cardLoads.get('run-3')).toEqual({ status: 'queued' });
      });

      it('gives a queued range Run a loading timeline Run that reads its history once it loads', async () => {
        server.holdLoads = true;
        server.addChain(runIds(8));
        const chain = track(await loadChain(server));

        chain.prioritizeRange(['run-4', 'run-5', 'run-6', 'run-7', 'run-8']);
        await settle();

        const timelineRun = chain.timelineRunOf('run-4');
        expect(chain.cardLoads.get('run-4')).toEqual({ status: 'queued' });
        expect(timelineRun?.status.kind).toBe('loading');
        expect(timelineRun?.history.lazyGroupsWithoutWorkflowTasks).toEqual([]);

        await finishLoad('run-7');
        await finishLoad('run-6');
        await finishLoad('run-5');

        expect(chain.cardLoads.get('run-4')).toEqual({ status: 'loading' });
        expect(chain.timelineRunOf('run-4')).toBe(timelineRun);
        expect(timelineRun?.history).toBe(
          server.controllers.get('run-4')!.history,
        );
      });

      it('holds the background until every range Run shows something', async () => {
        server.holdLoads = true;
        server.addChain(runIds(8));
        const chain = track(await loadChain(server));

        chain.prioritizeRange(['run-6', 'run-7', 'run-8']);
        server.controllers.get('run-8')!.firstEvent();
        server.controllers.get('run-7')!.firstEvent();
        await settle();
        expect(server.controllers.has('run-5')).toBe(false);

        await finishLoad('run-6');
        expect(server.controllers.has('run-5')).toBe(true);
      });

      it('moves a waiting Run back to the background when it leaves the range', async () => {
        server.holdLoads = true;
        server.addChain(runIds(8));
        const chain = track(await loadChain(server));
        chain.prioritizeRange(['run-3', 'run-4', 'run-5']);
        await settle();
        expect(controllerIds()).toEqual(['run-8', 'run-5', 'run-4']);

        chain.prioritizeRange(['run-8']);
        await finishLoad('run-5');

        expect(server.controllers.has('run-3')).toBe(false);
        expect(chain.cardLoads.get('run-3')).toEqual({ status: 'queued' });
      });

      it('gates the queue on the Latest Run again once the range returns to it', async () => {
        server.holdLoads = true;
        server.addChain(runIds(4));
        const chain = track(await loadChain(server));
        chain.prioritizeRange(['run-1']);
        await settle();

        chain.prioritizeRange(['run-4']);
        server.controllers.get('run-4')!.firstEvent();
        await settle();

        expect(server.controllers.has('run-3')).toBe(true);
      });

      it('starts a range Run as soon as the walk reaches it', async () => {
        server.holdLoads = true;
        server.addChain(runIds(5));
        const chain = createChain(server);
        track(chain);
        chain.prioritizeRange(['run-2', 'run-3']);
        void chain.load();
        await settle();

        expect(controllerIds()).toEqual(['run-5', 'run-3', 'run-2']);
        expect(chain.cardLoads.get('run-4')).toEqual({ status: 'queued' });
      });
    });

    describe('closed Run history', () => {
      const CLOSED_RUN_HISTORY_LIMIT = 10;
      const closedRunIds = runIds(21);
      const releasedRunIds = () =>
        closedRunIds.filter(
          (runId) => server.controllers.get(runId)?.dispose.mock.calls.length,
        );
      const keptRunIds = (chain: WorkflowExecutionChain) =>
        closedRunIds.filter((runId) => chain.controllers.has(runId));

      const loadTwentyCards = async ({ openLatest = false } = {}) => {
        server.addChain(runIds(22), { openLatest });
        const chain = track(await loadChain(server));
        await chain.loadOlder();
        await settle();
        return chain;
      };

      it('keeps history for ten closed Runs, nearest the Latest first', async () => {
        const chain = await loadTwentyCards();

        expect(chainRunIds(chain)).toEqual(runIds(22).slice(2));
        expect(releasedRunIds()).toEqual(runIds(11).slice(2));
        expect(keptRunIds(chain)).toEqual(runIds(21).slice(11));
        expect(chain.controllers.has('run-22')).toBe(true);
        for (const runId of releasedRunIds()) {
          expect(chain.summaries.get(runId)).toBeDefined();
          expect(chain.cardLoadOf(runId)).toEqual({ status: 'loaded' });
        }
      });

      it("keeps a released Run's close event", async () => {
        const closeEvents = new Map(
          closedRunIds.map((runId) => [runId, completed()]),
        );
        server.closeEvents = closeEvents;
        const chain = await loadTwentyCards();

        const [releasedRunId] = releasedRunIds();
        expect(chain.closeEventOf(releasedRunId)).toBe(
          closeEvents.get(releasedRunId),
        );
      });

      it('loads a released Run again when it enters the range', async () => {
        const chain = await loadTwentyCards();
        const released = server.controllers.get('run-3')!;

        chain.prioritizeRange(['run-3']);
        await settle();

        const reloaded = server.controllers.get('run-3')!;
        expect(reloaded).not.toBe(released);
        expect(reloaded.load).toHaveBeenCalledOnce();
        expect(chain.controllers.has('run-3')).toBe(true);
      });

      it("reads a released Run's new history when it loads again", async () => {
        const chain = await loadTwentyCards();
        const timelineRun = chain.timelineRunOf('run-3');
        expect(timelineRun?.status.kind).toBe('loading');
        expect(timelineRun?.history.lazyGroupsWithoutWorkflowTasks).toEqual([]);

        chain.prioritizeRange(['run-3']);
        await settle();

        expect(chain.timelineRunOf('run-3')).toBe(timelineRun);
        expect(timelineRun?.history).toBe(
          server.controllers.get('run-3')!.history,
        );
        expect(timelineRun?.workflow).toBe(
          chain.runs.find((run) => run.runId === 'run-3')?.workflow,
        );
      });

      it('holds the background while released range Runs wait to load', async () => {
        const chain = await loadTwentyCards();
        server.holdLoads = true;

        chain.prioritizeRange(['run-3', 'run-4', 'run-5']);
        await chain.loadOlder();
        server.controllers.get('run-5')!.firstEvent();
        server.controllers.get('run-4')!.firstEvent();
        await settle();

        expect(chain.controllers.has('run-3')).toBe(false);
        expect(server.controllers.has('run-2')).toBe(false);
      });

      it('holds the background until a reloading Run shows its new history', async () => {
        server.firstEventOnLoad = true;
        const chain = await loadTwentyCards();
        server.firstEventOnLoad = false;
        server.holdLoads = true;

        chain.prioritizeRange(['run-3']);
        await chain.loadOlder();
        await settle();
        expect(server.controllers.has('run-2')).toBe(false);

        server.controllers.get('run-3')!.firstEvent();
        await settle();
        expect(server.controllers.has('run-2')).toBe(true);
      });

      it('does not reload a released Run that leaves the range before it loads', async () => {
        const chain = await loadTwentyCards();
        const released = server.controllers.get('run-3')!;
        server.holdLoads = true;

        chain.prioritizeRange(['run-3', 'run-4', 'run-5']);
        await settle();
        chain.prioritizeRange(['run-22']);
        await finishLoad('run-5');

        expect(server.controllers.get('run-3')).toBe(released);
        expect(chain.controllers.has('run-3')).toBe(false);
        expect(chain.cardLoadOf('run-3')).toEqual({ status: 'loaded' });
      });

      it('keeps a Run that was in the range over the least recently used', async () => {
        const chain = await loadTwentyCards();

        chain.prioritizeRange(['run-3']);
        await settle();
        chain.prioritizeRange(['run-22']);
        await settle();

        expect(keptRunIds(chain)).toEqual(['run-3', ...runIds(21).slice(12)]);
      });

      it('keeps every Run of a range larger than the limit, reloading released ones', async () => {
        const chain = await loadTwentyCards();
        const rangeRunIds = closedRunIds.slice(2);

        chain.prioritizeRange(rangeRunIds);
        await settle();

        expect(keptRunIds(chain)).toEqual(rangeRunIds);
        for (const runId of rangeRunIds) {
          expect(chain.cardLoadOf(runId)).toEqual({ status: 'loaded' });
        }

        chain.prioritizeRange(['run-22']);
        await settle();

        expect(keptRunIds(chain)).toHaveLength(CLOSED_RUN_HISTORY_LIMIT);
      });

      it('never releases a range Run or the Latest Run, or an open Run', async () => {
        const chain = await loadTwentyCards({ openLatest: true });
        chain.prioritizeRange(['run-3']);
        await settle();

        expect(chain.controllers.has('run-3')).toBe(true);
        expect(chain.controllers.has('run-22')).toBe(true);
        expect(
          server.controllers.get('run-22')!.dispose,
        ).not.toHaveBeenCalled();
      });
    });

    it('starts no more cards after dispose', async () => {
      server.holdLoads = true;
      server.addChain(runIds(3));
      const chain = await loadChain(server);
      server.controllers.get('run-3')!.firstEvent();
      await settle();

      chain.dispose();
      await finishLoad('run-2');

      expect(server.controllers.has('run-1')).toBe(false);
      expect(chain.cardLoads.get('run-2')).toEqual({ status: 'loading' });
    });
  });

  describe('reset', () => {
    const terminated = () =>
      makeCloseEvent(
        'WorkflowExecutionTerminated',
        'workflowExecutionTerminatedEventAttributes',
      );

    it('follows the new Run when the Latest Run is reset', async () => {
      server.addChain(['run-1', 'run-2']);
      const chain = track(await loadChain(server));
      const listener = vi.fn();
      chain.subscribe(listener);

      server.reset('run-2', 'run-3');
      server.controllers.get('run-2')!.close(terminated());
      await settle();

      expect(chainRunIds(chain)).toEqual(['run-1', 'run-2', 'run-3']);
      expect(chain.latestRunId).toBe('run-3');
      expect(chain.status).toBe('ready');
      expect(listener).toHaveBeenCalledExactlyOnceWith({
        type: 'handOff',
        runId: 'run-3',
      });
    });

    it('closes the chain when a terminated Run was not reset', async () => {
      server.addChain(['run-1']);
      const chain = track(await loadChain(server));

      server.controllers.get('run-1')!.close(terminated());
      await settle();

      expect(chain.status).toBe('closed');
      expect(chain.latestRunId).toBe('run-1');
    });

    it('keeps the reset Run on load, between its predecessor and the new Run', async () => {
      server.addChain(runIds(3));
      server.reset('run-3', 'run-4');
      const chain = track(await loadChain(server));

      expect(chainRunIds(chain)).toEqual(runIds(4));
      expect(chain.boundary).toBe('chainStart');
    });

    it('keeps the first Run when it was reset', async () => {
      server.addChain(['run-1']);
      server.reset('run-1', 'run-2');
      const chain = track(await loadChain(server));

      expect(chainRunIds(chain)).toEqual(['run-1', 'run-2']);
      expect(chain.boundary).toBe('chainStart');
    });

    it('skips an intermediate reset Run on load when a reset Run is reset again', async () => {
      server.addChain(['run-1']);
      server.reset('run-1', 'run-2');
      server.reset('run-2', 'run-3');
      const chain = track(await loadChain(server));

      expect(chainRunIds(chain)).toEqual(['run-1', 'run-3']);
      expect(chain.boundary).toBe('chainStart');
    });
  });

  describe('hand-off', () => {
    it.each([
      [
        'continue-as-new',
        makeCloseEvent(
          'WorkflowExecutionContinuedAsNew',
          'workflowExecutionContinuedAsNewEventAttributes',
          'run-2',
        ),
      ],
      [
        'retry after failure',
        makeCloseEvent(
          'WorkflowExecutionFailed',
          'workflowExecutionFailedEventAttributes',
          'run-2',
        ),
      ],
      [
        'retry after timeout',
        makeCloseEvent(
          'WorkflowExecutionTimedOut',
          'workflowExecutionTimedOutEventAttributes',
          'run-2',
        ),
      ],
      ['cron', completed('run-2')],
    ])('follows the successor on %s', async (_, closeEvent) => {
      server.addChain(['run-1']);
      const chain = track(await loadChain(server));
      server.addChain(['run-1', 'run-2']);

      server.controllers.get('run-1')!.close(closeEvent);
      await settle();

      expect(chainRunIds(chain)).toEqual(['run-1', 'run-2']);
      expect(chain.latestRunId).toBe('run-2');
      expect(chain.status).toBe('ready');
      expect(server.controllers.get('run-2')?.load).toHaveBeenCalledWith(
        server.runs.get('run-2')?.workflow,
      );
      expect(server.controllers.get('run-1')?.dispose).not.toHaveBeenCalled();
    });

    it('keeps following when the successor closes too', async () => {
      server.addChain(['run-1']);
      const chain = track(await loadChain(server));
      server.addChain(['run-1', 'run-2', 'run-3']);

      server.controllers.get('run-1')!.close(completed('run-2'));
      await settle();
      server.controllers.get('run-2')!.close(completed('run-3'));
      await settle();

      expect(chainRunIds(chain)).toEqual(['run-1', 'run-2', 'run-3']);
      expect(chain.latestRunId).toBe('run-3');
    });

    it('is closed when the close event names no successor', async () => {
      server.addChain(['run-1']);
      const chain = track(await loadChain(server));

      server.controllers
        .get('run-1')!
        .close(
          makeCloseEvent(
            'WorkflowExecutionTerminated',
            'workflowExecutionTerminatedEventAttributes',
          ),
        );
      await settle();

      expect(chain.status).toBe('closed');
      expect(chain.latestRunId).toBe('run-1');
      expect(server.createController).toHaveBeenCalledTimes(1);
    });

    it('hands off when a Run already closed at load names a successor', async () => {
      server.addChain(['run-1'], { openLatest: false });
      const chain = track(await loadChain(server));
      expect(chain.status).toBe('closed');
      server.addChain(['run-1', 'run-2']);

      server.controllers.get('run-1')!.close(completed('run-2'));
      await settle();

      expect(chain.status).toBe('ready');
      expect(chain.latestRunId).toBe('run-2');
    });

    it('ignores a second close from the same Run', async () => {
      server.addChain(['run-1']);
      const chain = track(await loadChain(server));
      server.addChain(['run-1', 'run-2']);
      const controller = server.controllers.get('run-1')!;

      controller.close(completed('run-2'));
      controller.close(completed('run-2'));
      await settle();

      expect(chainRunIds(chain)).toEqual(['run-1', 'run-2']);
      expect(server.createController).toHaveBeenCalledTimes(2);
    });

    it('ignores a later close from an earlier Run', async () => {
      server.addChain(['run-1']);
      const chain = track(await loadChain(server));
      server.addChain(['run-1', 'run-2', 'run-3']);
      server.controllers.get('run-1')!.close(completed('run-2'));
      await settle();
      const describeCalls = server.describe.mock.calls.length;

      server.controllers.get('run-1')!.close(completed('run-3'));
      await settle();

      expect(chainRunIds(chain)).toEqual(['run-1', 'run-2']);
      expect(chain.latestRunId).toBe('run-2');
      expect(chain.status).toBe('ready');
      expect(server.describe.mock.calls.length).toBe(describeCalls);
    });
  });

  describe('fresh Describe', () => {
    it('re-describes the open Latest Run every 10s', async () => {
      server.addChain(['run-1']);
      const chain = track(await loadChain(server));
      const initial = server.describeCalls('run-1');
      const refreshed = makeWorkflow('run-1', {
        firstRunId: 'run-1',
        isRunning: true,
      });
      server.runs.set('run-1', {
        ...server.runs.get('run-1')!,
        workflow: refreshed,
      });

      await vi.advanceTimersByTimeAsync(REFRESH_INTERVAL_MS - 100);
      expect(server.describeCalls('run-1')).toBe(initial);

      await vi.advanceTimersByTimeAsync(100);
      await settle();
      expect(server.describeCalls('run-1')).toBe(initial + 1);
      expect(
        server.controllers.get('run-1')?.updateWorkflow,
      ).toHaveBeenCalledWith(refreshed);
      expect(chain.runs[0].workflow).toBe(refreshed);

      await vi.advanceTimersByTimeAsync(REFRESH_INTERVAL_MS);
      await settle();
      expect(server.describeCalls('run-1')).toBe(initial + 2);
    });

    it('does not re-describe a closed Latest Run', async () => {
      server.addChain(['run-1'], { openLatest: false });
      track(await loadChain(server));
      const initial = server.describeCalls('run-1');

      await vi.advanceTimersByTimeAsync(REFRESH_INTERVAL_MS * 3);

      expect(server.describeCalls('run-1')).toBe(initial);
    });

    it('describes once more on close, then stops', async () => {
      server.addChain(['run-1']);
      const chain = track(await loadChain(server));
      const initial = server.describeCalls('run-1');
      const closed = makeWorkflow('run-1', { firstRunId: 'run-1' });
      server.runs.set('run-1', {
        ...server.runs.get('run-1')!,
        workflow: closed,
      });

      server.controllers.get('run-1')!.close(completed());
      await settle();

      expect(server.describeCalls('run-1')).toBe(initial + 1);
      expect(chain.runs[0].workflow).toBe(closed);
      expect(
        server.controllers.get('run-1')?.updateWorkflow,
      ).toHaveBeenCalledWith(closed);

      await vi.advanceTimersByTimeAsync(REFRESH_INTERVAL_MS * 3);
      expect(server.describeCalls('run-1')).toBe(initial + 1);
    });

    it('moves the re-describe to the successor after a hand-off', async () => {
      server.addChain(['run-1']);
      track(await loadChain(server));
      server.addChain(['run-1', 'run-2']);
      server.controllers.get('run-1')!.close(completed('run-2'));
      await settle();
      const run1 = server.describeCalls('run-1');
      const run2 = server.describeCalls('run-2');

      await vi.advanceTimersByTimeAsync(REFRESH_INTERVAL_MS);
      await settle();

      expect(server.describeCalls('run-1')).toBe(run1);
      expect(server.describeCalls('run-2')).toBe(run2 + 1);
    });
  });

  describe('paused Latest Run', () => {
    const setLatestWorkflow = (
      runId: string,
      state: { isRunning?: boolean; isPaused?: boolean },
    ) => {
      const run = server.runs.get(runId)!;
      const workflow = makeWorkflow(runId, {
        firstRunId: 'run-1',
        startTime: run.workflow.startTime,
        ...state,
      });
      server.runs.set(runId, { ...run, workflow });
      return workflow;
    };

    it('keeps a chain loaded while paused open and re-describes it', async () => {
      server.addChain(['run-1']);
      setLatestWorkflow('run-1', { isPaused: true });
      const chain = track(await loadChain(server));
      const initial = server.describeCalls('run-1');

      expect(chain.status).toBe('ready');
      expect(chain.runs[0].workflow.status).toBe('Paused');

      await vi.advanceTimersByTimeAsync(REFRESH_INTERVAL_MS);
      await settle();

      expect(server.describeCalls('run-1')).toBe(initial + 1);
    });

    it('keeps refreshing through running → paused → running while the range is elsewhere', async () => {
      server.addChain(['run-1', 'run-2']);
      const chain = track(await loadChain(server));
      chain.prioritizeRange(['run-1']);
      const controller = server.controllers.get('run-2')!;

      const paused = setLatestWorkflow('run-2', { isPaused: true });
      await vi.advanceTimersByTimeAsync(REFRESH_INTERVAL_MS);
      await settle();

      expect(chain.status).toBe('ready');
      expect(chain.runs.at(-1)?.workflow).toBe(paused);
      expect(controller.updateWorkflow).toHaveBeenLastCalledWith(paused);

      const resumed = setLatestWorkflow('run-2', { isRunning: true });
      await vi.advanceTimersByTimeAsync(REFRESH_INTERVAL_MS);
      await settle();

      expect(chain.status).toBe('ready');
      expect(chain.runs.at(-1)?.workflow).toBe(resumed);
      expect(controller.updateWorkflow).toHaveBeenLastCalledWith(resumed);

      const describes = server.describeCalls('run-2');
      await vi.advanceTimersByTimeAsync(REFRESH_INTERVAL_MS);
      await settle();
      expect(server.describeCalls('run-2')).toBe(describes + 1);
    });

    it('closes when a re-describe sees the Latest Run closed before its history does', async () => {
      server.addChain(['run-1']);
      const chain = track(await loadChain(server));

      setLatestWorkflow('run-1', {});
      server.runs.get('run-1')!.closeEvent = completed();
      await vi.advanceTimersByTimeAsync(REFRESH_INTERVAL_MS);
      await settle();

      expect(chain.runs[0].workflow.status).toBe('Completed');
      expect(chain.status).toBe('closed');
    });

    it('hands off when a re-describe sees the Latest Run continued before its history does', async () => {
      server.addChain(['run-1']);
      const chain = track(await loadChain(server));
      server.addChain(['run-1', 'run-2']);
      server.runs.get('run-1')!.closeEvent = completed('run-2');

      await vi.advanceTimersByTimeAsync(REFRESH_INTERVAL_MS);
      await settle();

      expect(chain.status).toBe('ready');
      expect(chain.latestRunId).toBe('run-2');
      expect(chainRunIds(chain)).toEqual(['run-1', 'run-2']);
    });

    it('reports a failed next-run check and retries it', async () => {
      server.addChain(['run-1']);
      const chain = track(await loadChain(server));
      setLatestWorkflow('run-1', {});
      server.errors.set('close:run-1', networkError(503));

      await vi.advanceTimersByTimeAsync(REFRESH_INTERVAL_MS);
      await settle();

      expect(chain.nextRunCheckFailed).toBe(true);
      expect(chain.status).toBe('ready');

      server.errors.clear();
      server.runs.get('run-1')!.closeEvent = completed();
      chain.retryNextRunCheck();
      await settle();

      expect(chain.nextRunCheckFailed).toBe(false);
      expect(chain.status).toBe('closed');
    });

    it('clears a failed next-run check when the history delivers the close', async () => {
      server.addChain(['run-1']);
      const chain = track(await loadChain(server));
      setLatestWorkflow('run-1', {});
      server.errors.set('close:run-1', networkError(503));
      await vi.advanceTimersByTimeAsync(REFRESH_INTERVAL_MS);
      await settle();

      server.controllers.get('run-1')!.close(completed());
      await settle();

      expect(chain.nextRunCheckFailed).toBe(false);
      expect(chain.status).toBe('closed');
    });

    it('closes when a paused Run closes without a successor', async () => {
      server.addChain(['run-1']);
      setLatestWorkflow('run-1', { isPaused: true });
      const chain = track(await loadChain(server));
      const initial = server.describeCalls('run-1');

      server.controllers
        .get('run-1')!
        .close(
          makeCloseEvent(
            'WorkflowExecutionTerminated',
            'workflowExecutionTerminatedEventAttributes',
          ),
        );
      await settle();

      expect(chain.status).toBe('closed');
      expect(server.describeCalls('run-1')).toBe(initial + 1);
      await vi.advanceTimersByTimeAsync(REFRESH_INTERVAL_MS * 3);
      expect(server.describeCalls('run-1')).toBe(initial + 1);
    });

    it('hands off when a paused Run closes with a successor', async () => {
      server.addChain(['run-1']);
      setLatestWorkflow('run-1', { isPaused: true });
      const chain = track(await loadChain(server));
      server.addChain(['run-1', 'run-2']);

      server.controllers.get('run-1')!.close(completed('run-2'));
      await settle();

      expect(chain.latestRunId).toBe('run-2');
      expect(chain.status).toBe('ready');
    });
  });

  describe('discovery errors', () => {
    it('records the older Run when a walk-back hop exhausts its retries', async () => {
      server.addChain(runIds(4));
      server.errors.set('describe:run-2', networkError(503));
      const chain = track(await loadChain(server));

      expect(chain.failedOlderRunId).toBe('run-2');
      expect(chain.status).toBe('ready');
      expect(chainRunIds(chain)).toEqual(['run-3', 'run-4']);
      expect(chain.latestRunId).toBe('run-4');

      server.errors.clear();
      chain.retryOlderRun();
      await settle();

      expect(chain.failedOlderRunId).toBeNull();
      expect(chain.status).toBe('ready');
      expect(chainRunIds(chain)).toEqual(runIds(4));
      expect(chain.boundary).toBe('chainStart');
    });

    it('keeps the Latest Run when a hand-off hop fails, and retries it', async () => {
      server.addChain(['run-1']);
      const chain = track(await loadChain(server));
      server.addChain(['run-1', 'run-2']);
      server.errors.set('started:run-2', networkError(500));

      server.controllers.get('run-1')!.close(completed('run-2'));
      await settle();

      expect(chain.failedSuccessorRunId).toBe('run-2');
      expect(chain.latestRunId).toBe('run-1');

      server.errors.clear();
      chain.retrySuccessorRun();
      await settle();

      expect(chain.failedSuccessorRunId).toBeNull();
      expect(chain.status).toBe('ready');
      expect(chain.latestRunId).toBe('run-2');
    });

    it('marks the Latest Run stale when a re-describe fails, and resumes on retry', async () => {
      server.addChain(['run-1']);
      const chain = track(await loadChain(server));
      server.errors.set('describe:run-1', networkError(403));

      await vi.advanceTimersByTimeAsync(REFRESH_INTERVAL_MS);
      await settle();

      expect(chain.isStatusStale('run-1')).toBe(true);
      const failed = server.describeCalls('run-1');
      await vi.advanceTimersByTimeAsync(REFRESH_INTERVAL_MS * 2);
      expect(server.describeCalls('run-1')).toBe(failed);

      server.errors.clear();
      chain.retryStatus('run-1');
      await settle();

      expect(chain.isStatusStale('run-1')).toBe(false);
      expect(chain.status).toBe('ready');
      expect(server.describeCalls('run-1')).toBe(failed + 1);
      await vi.advanceTimersByTimeAsync(REFRESH_INTERVAL_MS);
      await settle();
      expect(server.describeCalls('run-1')).toBe(failed + 2);
    });

    it('retries a failed re-describe in the background and clears stale on success', async () => {
      server.addChain(['run-1']);
      const chain = track(await loadChain(server));
      server.errors.set('describe:run-1', networkError(502));

      await vi.advanceTimersByTimeAsync(REFRESH_INTERVAL_MS);
      await settle();

      expect(chain.isStatusStale('run-1')).toBe(true);
      const failed = server.describeCalls('run-1');
      await vi.advanceTimersByTimeAsync(FAILED_REFRESH_RETRY_INTERVAL_MS - 100);
      expect(server.describeCalls('run-1')).toBe(failed);

      server.errors.clear();
      await vi.advanceTimersByTimeAsync(100);
      await settle();

      expect(chain.isStatusStale('run-1')).toBe(false);
      expect(server.describeCalls('run-1')).toBe(failed + 1);
      await vi.advanceTimersByTimeAsync(REFRESH_INTERVAL_MS);
      await settle();
      expect(server.describeCalls('run-1')).toBe(failed + 2);
    });

    it('keeps each Run stale when final Describes fail for two Runs', async () => {
      server.addChain(['run-1']);
      const chain = track(await loadChain(server));
      server.addChain(['run-1', 'run-2']);
      server.errors.set('describe:run-1', networkError(500));
      server.controllers.get('run-1')!.close(completed('run-2'));
      await settle();
      server.errors.set('describe:run-2', networkError(500));
      server.controllers.get('run-2')!.close(completed());
      await settle();

      expect(chain.isStatusStale('run-1')).toBe(true);
      expect(chain.isStatusStale('run-2')).toBe(true);

      server.errors.clear();
      chain.retryStatus('run-1');
      await settle();

      expect(chain.isStatusStale('run-1')).toBe(false);
      expect(chain.isStatusStale('run-2')).toBe(true);
    });

    it('marks the Run stale when the final Describe fails', async () => {
      server.addChain(['run-1']);
      const chain = track(await loadChain(server));
      server.errors.set('describe:run-1', networkError(500));

      server.controllers.get('run-1')!.close(completed());
      await settle();

      expect(chain.isStatusStale('run-1')).toBe(true);
      expect(chain.status).toBe('closed');

      server.errors.clear();
      chain.retryStatus('run-1');
      await settle();

      expect(chain.isStatusStale('run-1')).toBe(false);
      expect(chain.status).toBe('closed');
    });

    it('takes the close time from the close event until the final Describe succeeds', async () => {
      server.addChain(['run-1']);
      const chain = track(await loadChain(server));
      server.errors.set('describe:run-1', networkError(500));
      const closeTime = hoursIn(2);

      expect(chain.closeTime).toBeUndefined();

      server.controllers.get('run-1')!.close({
        ...completed(),
        eventTime: closeTime,
      } as HistoryEvent);
      await settle();

      expect(chain.isStatusStale('run-1')).toBe(true);
      expect(chain.closeTime).toBe(closeTime);

      const endTime = hoursIn(3);
      server.runs.get('run-1')!.workflow.endTime = endTime;
      server.errors.clear();
      chain.retryStatus('run-1');
      await settle();

      expect(chain.closeTime).toBe(endTime);
    });

    it('stays closed while an older-Run walk fails and is retried', async () => {
      server.addChain(runIds(4), { openLatest: false });
      const endTime = hoursIn(5);
      server.runs.get('run-4')!.workflow.endTime = endTime;
      server.errors.set('describe:run-2', networkError(503));
      const chain = track(await loadChain(server));

      expect(chain.status).toBe('closed');
      expect(chain.failedOlderRunId).toBe('run-2');
      expect(chain.closeTime).toBe(endTime);

      chain.retryOlderRun();
      expect(chain.status).toBe('closed');
      await settle();

      expect(chain.status).toBe('closed');
      expect(chain.failedOlderRunId).toBe('run-2');

      server.errors.clear();
      chain.retryOlderRun();
      await settle();

      expect(chain.status).toBe('closed');
      expect(chain.failedOlderRunId).toBeNull();
      expect(chainRunIds(chain)).toEqual(runIds(4));
      expect(chain.closeTime).toBe(endTime);
    });
  });

  describe('dispose', () => {
    it('disposes every controller and stops the re-describe', async () => {
      server.addChain(['run-1']);
      const chain = await loadChain(server);
      server.addChain(['run-1', 'run-2']);
      server.controllers.get('run-1')!.close(completed('run-2'));
      await settle();
      const calls = server.describe.mock.calls.length;

      chain.dispose();
      await vi.advanceTimersByTimeAsync(REFRESH_INTERVAL_MS * 3);

      expect(server.controllers.get('run-1')?.dispose).toHaveBeenCalled();
      expect(server.controllers.get('run-2')?.dispose).toHaveBeenCalled();
      expect(server.describe.mock.calls.length).toBe(calls);
    });

    it('aborts in-flight requests and drops their results', async () => {
      server.addChain(runIds(3));
      let resolveCurrent: (workflow: WorkflowExecution) => void = () => {};
      let signal: AbortSignal | undefined;
      server.describe.mockImplementationOnce((_, requestSignal) => {
        signal = requestSignal;
        return new Promise((resolve) => {
          resolveCurrent = resolve;
        });
      });
      const chain = createChain(server);
      const loading = chain.load();

      chain.dispose();
      resolveCurrent(server.runs.get('run-3')!.workflow);
      await loading;
      await settle();

      expect(signal?.aborted).toBe(true);
      expect(chain.runs).toEqual([]);
      expect(chain.latestRunId).toBeNull();
      expect(chain.resolution).toEqual({ kind: 'resolving' });
      expect(chain.firstRun).toEqual({ status: 'loading' });
      expect(server.createController).not.toHaveBeenCalled();
    });

    it('drops a walk-back hop that resolves after dispose', async () => {
      server.addChain(runIds(3));
      const chain = createChain(server);
      await chain.load();

      chain.dispose();
      await settle();

      expect(chainRunIds(chain)).toEqual(['run-3']);
    });

    it('ignores close events after dispose', async () => {
      server.addChain(['run-1']);
      const chain = await loadChain(server);
      server.addChain(['run-1', 'run-2']);

      chain.dispose();
      server.controllers.get('run-1')!.close(completed('run-2'));
      await settle();

      expect(chain.latestRunId).toBe('run-1');
      expect(server.createController).toHaveBeenCalledTimes(1);
    });
  });

  describe('pending successor', () => {
    it('names the successor until its hop resolves', async () => {
      server.addChain(['run-1']);
      const chain = track(await loadChain(server));
      server.addChain(['run-1', 'run-2']);

      server.controllers.get('run-1')!.close(completed('run-2'));
      expect(chain.pendingSuccessorRunId).toBe('run-2');

      await settle();

      expect(chain.pendingSuccessorRunId).toBeNull();
      expect(chain.latestRunId).toBe('run-2');
    });

    it('clears when the hop fails', async () => {
      server.addChain(['run-1']);
      const chain = track(await loadChain(server));
      server.controllers.get('run-1')!.close(completed('run-2'));
      await vi.advanceTimersByTimeAsync(30_000);

      expect(chain.pendingSuccessorRunId).toBeNull();
      expect(chain.failedSuccessorRunId).toBe('run-2');
    });
  });

  describe('subscribe', () => {
    it('emits a hand-off with the new Latest Run', async () => {
      server.addChain(['run-1']);
      const chain = track(await loadChain(server));
      const listener = vi.fn();
      chain.subscribe(listener);
      server.addChain(['run-1', 'run-2']);

      server.controllers.get('run-1')!.close(completed('run-2'));
      await settle();

      expect(listener).toHaveBeenCalledExactlyOnceWith({
        type: 'handOff',
        runId: 'run-2',
      });
    });

    it('emits closed when the chain closes, but not for a chain closed at load', async () => {
      server.addChain(['run-1'], { openLatest: false });
      const closedAtLoad = track(createChain(server));
      const closedListener = vi.fn();
      closedAtLoad.subscribe(closedListener);
      void closedAtLoad.load();
      await settle();
      server.controllers.get('run-1')!.close(completed());
      await settle();
      expect(closedListener).not.toHaveBeenCalled();

      server.addChain(['run-1']);
      const chain = track(await loadChain(server));
      const listener = vi.fn();
      chain.subscribe(listener);
      server.controllers.get('run-1')!.close(completed());
      await settle();

      expect(listener).toHaveBeenCalledExactlyOnceWith({ type: 'closed' });
    });

    it('emits discoveryError once per failing step', async () => {
      server.addChain(runIds(12));
      server.errors.set('describe:run-1', networkError(503));
      const chain = track(await loadChain(server));
      const listener = vi.fn();
      chain.subscribe(listener);

      void chain.loadOlder();
      await vi.advanceTimersByTimeAsync(30_000);
      server.controllers.get('run-12')!.close(completed('run-13'));
      await vi.advanceTimersByTimeAsync(30_000);

      expect(chain.failedOlderRunId).toBe('run-1');
      expect(chain.failedSuccessorRunId).toBe('run-13');
      expect(listener.mock.calls).toEqual([
        [{ type: 'discoveryError', step: 'walkBack' }],
        [{ type: 'discoveryError', step: 'handOff' }],
      ]);
    });

    it('stops after unsubscribe and after dispose', async () => {
      server.addChain(['run-1']);
      const chain = await loadChain(server);
      const unsubscribed = vi.fn();
      const disposed = vi.fn();
      chain.subscribe(unsubscribed)();
      chain.subscribe(disposed);
      server.addChain(['run-1', 'run-2']);

      chain.dispose();
      server.controllers.get('run-1')!.close(completed('run-2'));
      await settle();

      expect(unsubscribed).not.toHaveBeenCalled();
      expect(disposed).not.toHaveBeenCalled();
    });
  });
});
