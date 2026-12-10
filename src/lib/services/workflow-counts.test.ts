import { afterEach, describe, expect, test, vi } from 'vitest';

import { requestFromAPI } from '$lib/utilities/request-from-api';
import { TASK_FAILURES_QUERY } from '$lib/utilities/workflow-task-failures';

import { fetchWorkflowTaskFailures } from './workflow-counts';

vi.mock('$lib/utilities/request-from-api', () => ({
  requestFromAPI: vi.fn(),
}));

const requestedQuery = () =>
  vi.mocked(requestFromAPI).mock.calls[0][1]?.params?.query;

describe('fetchWorkflowTaskFailures', () => {
  afterEach(() => {
    vi.mocked(requestFromAPI).mockReset();
  });

  test('counts task failures across the namespace without a base query', async () => {
    vi.mocked(requestFromAPI).mockResolvedValue({ count: '4' });

    const count = await fetchWorkflowTaskFailures('default');

    expect(count).toBe(4);
    expect(requestedQuery()).toBe(TASK_FAILURES_QUERY);
  });

  test('narrows the task failures count to the base query', async () => {
    vi.mocked(requestFromAPI).mockResolvedValue({ count: '2' });

    const count = await fetchWorkflowTaskFailures(
      'default',
      '`WorkflowType`="Hello"',
    );

    expect(count).toBe(2);
    expect(requestedQuery()).toBe(
      `\`WorkflowType\`="Hello" AND ${TASK_FAILURES_QUERY}`,
    );
  });

  test('returns 0 when the request fails', async () => {
    vi.mocked(requestFromAPI).mockRejectedValue(new Error('boom'));

    expect(await fetchWorkflowTaskFailures('default', 'x')).toBe(0);
  });
});
