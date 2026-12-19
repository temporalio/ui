import {
  fetchHistoryHead,
  fetchHistoryTail,
} from '$lib/services/fetch-bidirectional';
import { WorkflowHistoryController } from '$lib/services/workflow-history-controller.svelte';
import { fetchWorkflow } from '$lib/services/workflow-service';
import { handleUnauthorizedOrForbiddenError } from '$lib/utilities/handle-error';
import { isWorkflowCloseEvent } from '$lib/utilities/is-event-type';
import type { APIErrorResponse } from '$lib/utilities/request-from-api';

import type { ChainClient } from './types';

const describe: ChainClient['describe'] = async (
  { namespace, workflowId, runId },
  signal,
) => {
  const { workflow, error } = await fetchWorkflow(
    { namespace, workflowId, runId },
    (input, init) => fetch(input, { ...init, signal }),
  );
  if (error) {
    handleUnauthorizedOrForbiddenError(error as unknown as APIErrorResponse);
    throw error;
  }
  if (!workflow) {
    throw new Error('Missing workflow execution response.');
  }
  return workflow;
};

const fetchStartedEvent: ChainClient['fetchStartedEvent'] = async (
  workflowExecutionIdentity,
  signal,
) => {
  const [startedEvent] = await fetchHistoryHead({
    ...workflowExecutionIdentity,
    signal,
    maximumPageSize: 1,
  });
  if (!startedEvent) {
    throw new Error('Missing workflow execution started event.');
  }
  return startedEvent;
};

const fetchCloseEvent: ChainClient['fetchCloseEvent'] = async (
  workflowExecutionIdentity,
  signal,
) => {
  const [closeEvent] = await fetchHistoryTail({
    ...workflowExecutionIdentity,
    signal,
    maximumPageSize: 1,
  });
  if (!closeEvent || !isWorkflowCloseEvent(closeEvent)) {
    throw new Error('Missing workflow execution close event.');
  }
  return closeEvent;
};

const createController: ChainClient['createController'] = (
  workflowExecutionIdentity,
  { onClose, onFirstEvent, onLivePollError },
) =>
  new WorkflowHistoryController({
    workflowExecutionIdentity,
    onClose,
    onFirstEvent,
    onLivePollError,
  });

export const client: ChainClient = {
  describe,
  fetchStartedEvent,
  fetchCloseEvent,
  createController,
};
