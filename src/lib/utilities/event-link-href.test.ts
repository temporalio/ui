import { describe, expect, it } from 'vitest';

import { basePath } from '$lib/utilities/resolve-path';

import { getEventLinkHref } from './event-link-href';

describe('getEventLinkHref', () => {
  it('should return event history event route when eventId exists', () => {
    const link = {
      workflowEvent: {
        namespace: 'test-ns',
        workflowId: 'test-wf',
        runId: 'test-run',
        eventRef: {
          eventId: '42',
        },
      },
    };

    const result = getEventLinkHref(link);
    expect(result).toBe(
      `${basePath()}/namespaces/test-ns/workflows/test-wf/test-run/history/events/42`,
    );
  });

  it('should return event history event route with eventId 1 for workflow execution started', () => {
    const link = {
      workflowEvent: {
        namespace: 'test-ns',
        workflowId: 'test-wf',
        runId: 'test-run',
        eventRef: {
          eventType: 'EVENT_TYPE_WORKFLOW_EXECUTION_STARTED',
        },
      },
    };

    const result = getEventLinkHref(link);
    expect(result).toBe(
      `${basePath()}/namespaces/test-ns/workflows/test-wf/test-run/history/events/1`,
    );
  });

  it('should return event history event route with requestId when requestId exists', () => {
    const link = {
      workflowEvent: {
        namespace: 'test-ns',
        workflowId: 'test-wf',
        runId: 'test-run',
        requestIdRef: {
          requestId: 'req-123',
        },
      },
    };

    const result = getEventLinkHref(link);
    expect(result).toBe(
      `${basePath()}/namespaces/test-ns/workflows/test-wf/test-run/history/events/req-123`,
    );
  });

  it('should return timeline route as fallback', () => {
    const link = {
      workflowEvent: {
        namespace: 'test-ns',
        workflowId: 'test-wf',
        runId: 'test-run',
      },
    };

    const result = getEventLinkHref(link);
    expect(result).toBe(
      `${basePath()}/namespaces/test-ns/workflows/test-wf/test-run/timeline`,
    );
  });

  it('should prioritize eventId over other conditions', () => {
    const link = {
      workflowEvent: {
        namespace: 'test-ns',
        workflowId: 'test-wf',
        runId: 'test-run',
        eventRef: {
          eventId: '99',
          eventType: 'EVENT_TYPE_WORKFLOW_EXECUTION_STARTED',
        },
        requestIdRef: {
          requestId: 'req-456',
        },
      },
    };

    const result = getEventLinkHref(link);
    expect(result).toBe(
      `${basePath()}/namespaces/test-ns/workflows/test-wf/test-run/history/events/99`,
    );
  });

  it('should return the source Callbacks route for callback links', () => {
    const link = {
      callback: {
        namespace: 'test-ns',
        execution: {
          type: 'EXECUTION_TYPE_NEXUS_OPERATION' as const,
          businessId: 'operation-1',
          runId: 'run-1',
        },
        requestId: 'req-1',
      },
    };

    const result = getEventLinkHref(link);
    expect(result).toBe(
      `${basePath()}/namespaces/test-ns/nexus-operations/operation-1/run-1/callbacks?requestId=req-1`,
    );
  });
});
