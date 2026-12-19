import { describe, expect, it } from 'vitest';

import {
  makeActivityScheduled,
  makeWorkflowStarted,
  makeWorkflowTaskGroup,
} from '$lib/services/test-helpers/synthetic-events';
import type { WorkflowHistoryController } from '$lib/services/workflow-history-controller.svelte';
import type { WorkflowExecution } from '$lib/types/workflows';

import {
  createControllerTimelineRun,
  createLoadedTimelineRun,
  type TimelineRunStatus,
} from './timeline-run';

const identity = { namespace: 'default', workflowId: 'workflow', runId: 'a' };

const workflow = {
  id: 'workflow',
  runId: 'a',
  historyEvents: '12',
} as unknown as WorkflowExecution;

type ControllerState = Pick<
  WorkflowHistoryController,
  'fetchComplete' | 'loading' | 'descMinId' | 'totalExpectedEvents'
>;

const controller = (state: ControllerState) =>
  state as unknown as WorkflowHistoryController;

const loadError = new Error('boom');

describe('createControllerTimelineRun', () => {
  it.each<[string, ControllerState | undefined, TimelineRunStatus]>([
    [
      'loaded once the fetch completes',
      {
        fetchComplete: true,
        loading: false,
        descMinId: 40,
        totalExpectedEvents: 80,
      },
      { kind: 'loaded' },
    ],
    [
      'loading without a controller, expecting the workflow’s event count',
      undefined,
      { kind: 'loading', descMinId: 0, totalExpectedEvents: 12 },
    ],
    [
      'loading with the controller’s cursor and event count',
      {
        fetchComplete: false,
        loading: true,
        descMinId: 40,
        totalExpectedEvents: 80,
      },
      { kind: 'loading', descMinId: 40, totalExpectedEvents: 80 },
    ],
    [
      'loading with the workflow’s event count before the controller has one',
      {
        fetchComplete: false,
        loading: true,
        descMinId: 0,
        totalExpectedEvents: 0,
      },
      { kind: 'loading', descMinId: 0, totalExpectedEvents: 12 },
    ],
    [
      'partial with the load error once the fetch stops early',
      {
        fetchComplete: false,
        loading: false,
        descMinId: 40,
        totalExpectedEvents: 80,
      },
      {
        kind: 'partial',
        descMinId: 40,
        totalExpectedEvents: 80,
        error: loadError,
      },
    ],
  ])('is %s', (_, state, status) => {
    const run = createControllerTimelineRun({
      identity,
      getController: () => state && controller(state),
      getWorkflow: () => workflow,
      getLoadError: () => loadError,
    });

    expect(run.status).toEqual(status);
  });

  it('shares one empty history between Runs without a controller', () => {
    const runWithoutController = () =>
      createControllerTimelineRun({
        identity,
        getController: () => undefined,
        getWorkflow: () => workflow,
      });

    const { history } = runWithoutController();

    expect(history.lazyGroupsWithoutWorkflowTasks).toEqual([]);
    expect(runWithoutController().history).toBe(history);
  });
});

describe('createLoadedTimelineRun', () => {
  const events = [
    makeWorkflowStarted(1),
    ...makeWorkflowTaskGroup(2),
    makeActivityScheduled(5),
  ];

  it.each([
    { pendingActivities: [{ activityId: '5' }], isPending: true },
    { pendingActivities: [], isPending: false },
  ])(
    'groups a scheduled activity as pending only while the workflow lists it (isPending $isPending)',
    ({ pendingActivities, isPending }) => {
      const run = createLoadedTimelineRun({
        workflow: { ...workflow, pendingActivities } as WorkflowExecution,
        identity,
        events,
      });

      expect(run.status).toEqual({ kind: 'loaded' });
      expect(
        run.history.lazyGroupsWithoutWorkflowTasks.map((group) => ({
          id: group.id,
          isPending: group.isPending,
        })),
      ).toEqual([{ id: '5', isPending }]);
    },
  );
});
