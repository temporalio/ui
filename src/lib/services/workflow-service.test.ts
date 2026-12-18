import { afterEach, describe, expect, test, vi } from 'vitest';

import { base } from '$app/paths';

import {
  fetchAllWorkflows,
  fetchInitialValuesForStartWorkflow,
  fetchWorkflowForRunId,
  fetchWorkflowWithRetry,
} from './workflow-service';
import { getApiOrigin } from '../utilities/get-api-origin';
import { requestFromAPI } from '../utilities/request-from-api';

vi.mock('../utilities/request-from-api', () => ({
  requestFromAPI: vi.fn().mockImplementation(
    () =>
      new Promise((resolve) =>
        resolve({
          executions: [],
          nextPageToken: '',
        }),
      ),
  ),
}));

const origin = getApiOrigin();

describe('workflow service', () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.mocked(requestFromAPI).mockReset();
    vi.mocked(requestFromAPI).mockResolvedValue({
      executions: [],
      nextPageToken: '',
    });
  });

  describe('fetchAllWorkflows', () => {
    test('preserves queries with "%"', async () => {
      await fetchAllWorkflows('test', {
        query: 'WorkflowType LIKE "cron%"',
      });

      expect(requestFromAPI).toHaveBeenCalledOnce();
      expect(requestFromAPI).toHaveBeenCalledWith(
        `${origin}${base}/api/v1/namespaces/test/workflows`,
        {
          handleError: expect.any(Function),
          onError: expect.any(Function),
          params: {
            query: 'WorkflowType LIKE "cron%"',
          },
          request: expect.any(Function),
        },
      );
    });
  });

  describe('fetchWorkflowForRunId', () => {
    test('is called with the correct params', async () => {
      const workflowId = 'temporal.test%';
      await fetchWorkflowForRunId({ namespace: 'test', workflowId });

      expect(requestFromAPI).toHaveBeenCalledOnce();
      expect(requestFromAPI).toHaveBeenCalledWith(
        `${origin}${base}/api/v1/namespaces/test/workflows`,
        {
          params: {
            query: `WorkflowId="${workflowId}"`,
            pageSize: '1',
          },
          request: expect.any(Function),
        },
      );
    });
  });

  describe('fetchWorkflowWithRetry', () => {
    const parameters = {
      namespace: 'test',
      workflowId: 'workflow-id',
      runId: 'run-id',
    };
    const workflowResponse = {
      workflowExecutionInfo: { execution: { workflowId: 'workflow-id' } },
    };
    const serverError = {
      statusCode: 503,
      statusText: 'Service Unavailable',
      response: {},
    };
    const notFoundError = {
      statusCode: 404,
      statusText: 'Not Found',
      response: {},
    };

    test('retries transient errors until the request succeeds', async () => {
      vi.mocked(requestFromAPI)
        .mockRejectedValueOnce(new TypeError('Failed to fetch'))
        .mockRejectedValueOnce(serverError)
        .mockResolvedValueOnce(workflowResponse);

      const { workflow, error } = await fetchWorkflowWithRetry(parameters, {
        signal: new AbortController().signal,
        initialRetryDelayMs: 0,
      });

      expect(requestFromAPI).toHaveBeenCalledTimes(3);
      expect(error).toBeUndefined();
      expect(workflow?.id).toBe('workflow-id');
    });

    test('returns the last error once retries run out', async () => {
      vi.mocked(requestFromAPI).mockRejectedValue(serverError);

      const { workflow, error } = await fetchWorkflowWithRetry(parameters, {
        signal: new AbortController().signal,
        maxRetries: 2,
        initialRetryDelayMs: 0,
      });

      expect(requestFromAPI).toHaveBeenCalledTimes(3);
      expect(workflow).toBeUndefined();
      expect(error).toBe(serverError);
    });

    test('does not retry errors that are not transient', async () => {
      vi.mocked(requestFromAPI).mockRejectedValueOnce(notFoundError);

      const { error } = await fetchWorkflowWithRetry(parameters, {
        signal: new AbortController().signal,
        initialRetryDelayMs: 0,
      });

      expect(requestFromAPI).toHaveBeenCalledOnce();
      expect(error).toBe(notFoundError);
    });

    test('stops retrying once the signal is aborted', async () => {
      const fetchAbortController = new AbortController();
      vi.mocked(requestFromAPI).mockImplementationOnce(async () => {
        fetchAbortController.abort();
        throw serverError;
      });

      const { error } = await fetchWorkflowWithRetry(parameters, {
        signal: fetchAbortController.signal,
        initialRetryDelayMs: 0,
      });

      expect(requestFromAPI).toHaveBeenCalledOnce();
      expect(error).toBe(serverError);
    });

    test('passes the abort signal to the request', async () => {
      const request = vi.fn();
      vi.mocked(requestFromAPI).mockImplementationOnce(
        async (_endpoint, init) => {
          await init?.request?.('https://example.com');
          return workflowResponse;
        },
      );
      const fetchAbortController = new AbortController();

      await fetchWorkflowWithRetry(parameters, {
        signal: fetchAbortController.signal,
        request,
      });

      expect(request).toHaveBeenCalledWith('https://example.com', {
        signal: fetchAbortController.signal,
      });
    });
  });

  describe('fetchInitialValuesForStartWorkflow', () => {
    const listUrl = `${origin}${base}/api/v1/namespaces/test/workflows`;
    const workflowUrl = `${origin}${base}/api/v1/namespaces/test/workflows/workflow-id`;
    const historyUrl = `${origin}${base}/api/v1/namespaces/test/workflows/workflow-id/history`;

    const encodeBase64 = (value: string) =>
      Buffer.from(value, 'utf-8').toString('base64');

    const listResponse = {
      executions: [
        {
          execution: {
            workflowId: 'workflow-id',
            runId: 'run-id',
          },
        },
      ],
    };

    const workflowResponse = {
      executionConfig: {
        userMetadata: {
          summary: {
            metadata: { encoding: encodeBase64('json/plain') },
            data: encodeBase64(JSON.stringify('Workflow summary')),
          },
          details: {
            metadata: { encoding: encodeBase64('json/plain') },
            data: encodeBase64(JSON.stringify('Workflow details')),
          },
        },
      },
      workflowExecutionInfo: {
        execution: {
          workflowId: 'workflow-id',
          runId: 'run-id',
        },
        searchAttributes: {
          indexedFields: {
            CustomKeyword: {
              metadata: {
                encoding: encodeBase64('json/plain'),
                type: encodeBase64('Keyword'),
              },
              data: encodeBase64(JSON.stringify('custom-value')),
            },
          },
        },
      },
    };

    const historyResponse = {
      history: {
        events: [
          {
            eventId: '1',
            eventTime: '2026-01-01T00:00:00Z',
            eventType: 'WorkflowExecutionStarted',
            workflowExecutionStartedEventAttributes: {
              input: {
                payloads: [
                  {
                    metadata: {
                      encoding: encodeBase64('json/plain'),
                    },
                    data: encodeBase64(JSON.stringify({ hello: 'world' })),
                  },
                ],
              },
            },
          },
        ],
      },
    };

    test('runs list query, then fetches workflow and initial event in parallel and decodes initial values', async () => {
      let resolveWorkflow!: (value: unknown) => void;
      let resolveHistory!: (value: unknown) => void;

      vi.mocked(requestFromAPI).mockImplementation((endpoint) => {
        if (endpoint === listUrl) {
          return Promise.resolve(listResponse);
        }
        if (endpoint === workflowUrl) {
          return new Promise((resolve) => {
            resolveWorkflow = resolve;
          });
        }
        if (endpoint === historyUrl) {
          return new Promise((resolve) => {
            resolveHistory = resolve;
          });
        }
        throw new Error(`Unexpected request to ${endpoint}`);
      });

      const pending = fetchInitialValuesForStartWorkflow({
        namespace: 'test',
        workflowId: 'workflow-id',
        runId: 'run-id',
        workflowType: 'TestWorkflow',
      });

      await vi.waitFor(() => {
        expect(requestFromAPI).toHaveBeenCalledTimes(3);
      });

      expect(requestFromAPI).toHaveBeenCalledWith(
        listUrl,
        expect.objectContaining({
          params: {
            query:
              'RunId = "run-id" AND WorkflowType = "TestWorkflow" AND WorkflowId = "workflow-id"',
            pageSize: '1',
          },
        }),
      );
      expect(requestFromAPI).toHaveBeenCalledWith(
        workflowUrl,
        expect.objectContaining({
          params: { 'execution.runId': 'run-id' },
        }),
      );
      expect(requestFromAPI).toHaveBeenCalledWith(
        historyUrl,
        expect.objectContaining({
          params: { maximumPageSize: '1', 'execution.runId': 'run-id' },
        }),
      );

      resolveWorkflow(workflowResponse);
      resolveHistory(historyResponse);

      const result = await pending;
      expect(result).toEqual({
        input: '{"hello":"world"}',
        encoding: 'json/plain',
        messageType: '',
        summary: 'Workflow summary',
        details: 'Workflow details',
        searchAttributes: {
          CustomKeyword: 'custom-value',
        },
      });
    });

    test('returns empty values when no matching execution exists', async () => {
      vi.mocked(requestFromAPI).mockResolvedValueOnce({ executions: [] });

      const result = await fetchInitialValuesForStartWorkflow({
        namespace: 'test',
        workflowType: 'MissingWorkflow',
      });

      expect(requestFromAPI).toHaveBeenCalledOnce();
      expect(result).toEqual({
        input: '',
        encoding: 'json/plain',
        messageType: '',
        searchAttributes: undefined,
        summary: '',
        details: '',
      });
    });

    test('returns empty values when initial event is missing', async () => {
      vi.mocked(requestFromAPI).mockImplementation(async (endpoint) => {
        if (endpoint === listUrl) return listResponse;
        if (endpoint === workflowUrl) return workflowResponse;
        if (endpoint === historyUrl) return { history: { events: [] } };
        throw new Error(`Unexpected request to ${endpoint}`);
      });

      const result = await fetchInitialValuesForStartWorkflow({
        namespace: 'test',
        workflowId: 'workflow-id',
        runId: 'run-id',
      });

      expect(result).toEqual({
        input: '',
        encoding: 'json/plain',
        messageType: '',
        searchAttributes: undefined,
        summary: '',
        details: '',
      });
    });
  });
});
