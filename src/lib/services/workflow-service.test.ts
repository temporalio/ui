import { afterEach, describe, expect, test, vi } from 'vitest';

import { basePath } from '$lib/utilities/resolve-path';

import {
  fetchAllWorkflows,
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
  });

  describe('fetchAllWorkflows', () => {
    test('preserves queries with "%"', async () => {
      await fetchAllWorkflows('test', {
        query: 'WorkflowType LIKE "cron%"',
      });

      expect(requestFromAPI).toHaveBeenCalledOnce();
      expect(requestFromAPI).toHaveBeenCalledWith(
        `${origin}${basePath()}/api/v1/namespaces/test/workflows`,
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
        `${origin}${basePath()}/api/v1/namespaces/test/workflows`,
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
});
