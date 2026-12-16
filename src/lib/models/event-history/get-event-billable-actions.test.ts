import { describe, expect, it } from 'vitest';

import {
  makeNexusOperationScheduled,
  makeWorkflowStarted,
} from '$lib/services/test-helpers/synthetic-events';
import type { HistoryEvent } from '$lib/types/events';

import { toEventHistory } from '.';

const systemSignalWithStart = {
  endpoint: '__temporal_system',
  service: 'temporal.api.workflowservice.v1.WorkflowService',
  operation: 'SignalWithStartWorkflowExecution',
};

describe('Nexus estimated billable actions', () => {
  it.each([
    {
      name: 'System Nexus SignalWithStart',
      attributes: systemSignalWithStart,
      expected: 0,
    },
    {
      name: 'ordinary Nexus operation',
      attributes: { endpoint: 'customer', service: 'Echo', operation: 'echo' },
      expected: 1,
    },
    {
      name: 'SignalWithStart on a customer endpoint',
      attributes: { ...systemSignalWithStart, endpoint: 'customer' },
      expected: 1,
    },
    {
      name: 'another system service',
      attributes: { ...systemSignalWithStart, service: 'another-service' },
      expected: 1,
    },
    {
      name: 'another system operation',
      attributes: { ...systemSignalWithStart, operation: 'AnotherOperation' },
      expected: 1,
    },
    {
      name: 'missing endpoint',
      attributes: { ...systemSignalWithStart, endpoint: undefined },
      expected: 1,
    },
    {
      name: 'missing service',
      attributes: { ...systemSignalWithStart, service: undefined },
      expected: 1,
    },
    {
      name: 'missing operation',
      attributes: { ...systemSignalWithStart, operation: undefined },
      expected: 1,
    },
  ])('counts $name as $expected', ({ attributes, expected }) => {
    const [event] = toEventHistory([
      {
        ...makeNexusOperationScheduled(5),
        nexusOperationScheduledEventAttributes: attributes,
      },
    ]);

    expect(event.billableActions).toBe(expected);
  });

  it.each([
    { name: 'new target', signalEventId: 2, expectedTargetActions: 1 },
    { name: 'existing target', signalEventId: 10, expectedTargetActions: 2 },
  ])(
    'counts the action only in the $name history',
    ({ signalEventId, expectedTargetActions }) => {
      const caller = toEventHistory([
        {
          ...makeNexusOperationScheduled(5),
          nexusOperationScheduledEventAttributes: systemSignalWithStart,
        },
      ]);
      const target = toEventHistory([
        makeWorkflowStarted(1),
        {
          ...makeWorkflowStarted(signalEventId),
          eventType: 'WorkflowExecutionSignaled',
          workflowExecutionStartedEventAttributes: undefined,
          workflowExecutionSignaledEventAttributes: { signalName: 'signal' },
        } as HistoryEvent,
      ]);

      expect(caller[0].billableActions).toBe(0);
      expect(target[1].billableActions).toBe(signalEventId === 2 ? 0 : 1);
      expect(
        [...caller, ...target].reduce(
          (total, event) => total + (event.billableActions ?? 0),
          0,
        ),
      ).toBe(expectedTargetActions);
    },
  );
});
