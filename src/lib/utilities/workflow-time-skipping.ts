import type { WorkflowExecution } from '$lib/types/workflows';

import { getValidTimeMs } from './format-time';

export const getWorkflowVirtualTime = (
  workflow: WorkflowExecution | null | undefined,
): number | undefined =>
  getValidTimeMs(workflow?.workflowExtendedInfo?.timeSkippingInfo?.currentTime);

export const getWorkflowCurrentTime = (
  workflow: WorkflowExecution | null | undefined,
  fallbackNow: number = Date.now(),
): number => getWorkflowVirtualTime(workflow) ?? fallbackNow;

export const getWorkflowLatestTime = (
  workflow: WorkflowExecution | null | undefined,
  fallbackNow: number = Date.now(),
  latestEventTimeMs?: number,
): number => {
  const endTimeMs = getValidTimeMs(workflow?.endTime);
  if (endTimeMs !== undefined) {
    return endTimeMs;
  }

  const virtualTimeMs = getWorkflowVirtualTime(workflow);
  if (virtualTimeMs === undefined) {
    return fallbackNow;
  }

  return Math.max(virtualTimeMs, latestEventTimeMs ?? virtualTimeMs);
};

const TIME_SKIPPING_ENABLED_SEARCH_ATTRIBUTE = 'TemporalTimeSkippingEnabled';

export const isWorkflowTimeSkippingEnabled = (
  workflow: WorkflowExecution,
): boolean => {
  const effectiveConfigEnabled =
    workflow.workflowExtendedInfo?.timeSkippingInfo?.effectiveConfig?.enabled;

  if (effectiveConfigEnabled !== undefined && effectiveConfigEnabled !== null) {
    return effectiveConfigEnabled;
  }

  const searchAttributeValue: unknown =
    workflow.searchAttributes?.indexedFields?.[
      TIME_SKIPPING_ENABLED_SEARCH_ATTRIBUTE
    ];
  return searchAttributeValue === true;
};
