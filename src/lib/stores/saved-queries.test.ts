import { describe, expect, it } from 'vitest';

import { TASK_FAILURES_QUERY } from '$lib/utilities/workflow-task-failures';

import { getSystemWorkflowViews } from './saved-queries';

describe('getSystemWorkflowViews', () => {
  it('labels the task failures quick view and explains its running-task scope', () => {
    const views = getSystemWorkflowViews(true, 0);
    const taskFailures = views.find((view) => view.id === 'task-failures');

    expect(taskFailures).toMatchObject({
      id: 'task-failures',
      name: 'Task Failures',
      query: TASK_FAILURES_QUERY,
      count: 0,
      tooltip: 'Running workflows with failed or timed-out workflow tasks',
    });
  });

  it('omits the task failures quick view when the search attribute is unavailable', () => {
    const views = getSystemWorkflowViews(false, 2);
    expect(views.find((view) => view.id === 'task-failures')).toBeUndefined();
  });
});
