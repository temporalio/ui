import { get } from 'svelte/store';

import { BROWSER } from 'esm-env';

import { resolve as resolveRoute } from '$app/paths';
import type { RouteId, RouteParams } from '$app/types';

import {
  eventFilterSort,
  workflowViewPreference,
} from '$lib/stores/event-view';
import type { EventView } from '$lib/types/events';
import type { Settings } from '$lib/types/global';
import { encodeURIForSvelte } from '$lib/utilities/encode-uri';
import { resolvePath as resolve } from '$lib/utilities/resolve-path';
import { toURL } from '$lib/utilities/to-url';

import { getRoutePrefix } from './core-provider';

const withPrefix = <T extends RouteId>(
  route: T,
  params: RouteParams<T>,
): string => {
  const prefix = getRoutePrefix();
  return resolve(prefix ? `${prefix}${route}` : route, params);
};

interface RouteParameters {
  namespace: string;
  workflow: string;
  run: string;
  view?: EventView | string;
  queryParams?: Record<string, string>;
  eventId?: string;
  eventType?: string;
  requestId?: string;
  scheduleId: string;
  queue: string;
  schedule: string;
  query?: string;
  search?: string;
  page?: string;
  archival?: boolean;
}

export type NamespaceParameter = Pick<RouteParameters, 'namespace'>;
export type QueryParameters = Pick<
  RouteParameters,
  'namespace' | 'query' | 'page'
>;
export type TaskQueueParameters = Pick<RouteParameters, 'namespace' | 'queue'>;
export type WorkflowParameters = Pick<
  RouteParameters,
  'namespace' | 'workflow' | 'run'
>;
export type ScheduleParameters = Pick<
  RouteParameters,
  'namespace' | 'scheduleId'
>;
export type EventHistoryParameters = Pick<
  RouteParameters,
  'namespace' | 'workflow' | 'run' | 'eventId' | 'view' | 'queryParams'
>;
export type EventParameters = Pick<
  RouteParameters,
  | 'namespace'
  | 'workflow'
  | 'run'
  | 'view'
  | 'eventId'
  | 'eventType'
  | 'requestId'
>;

export type AuthenticationParameters = {
  settings: Settings;
  searchParams?: Pick<URLSearchParams, 'get'>;
  originUrl?: string;
};

export interface StartActivityExecutionQueryParams {
  activityId: string;
  activityType: string;
  taskQueue: string;
  startToCloseTimeout: string;
  scheduleToCloseTimeout: string;
  runId: string;
}

export interface StartNexusOperationQueryParams {
  operationId: string;
  endpoint: string;
  service: string;
  operation: string;
  runId: string;
}

export const routeForNamespaces = (): string => {
  return withPrefix('/(app)/namespaces', {});
};

export const routeForNexus = (): string => {
  return withPrefix('/(app)/nexus', {});
};

export const routeForCatalog = ({ namespace }: NamespaceParameter): string => {
  return withPrefix('/(app)/namespaces/[namespace]/catalog', {
    namespace,
  });
};

export const routeForAgents = ({ namespace }: NamespaceParameter): string => {
  return withPrefix('/(app)/namespaces/[namespace]/agents', {
    namespace,
  });
};

export const routeForCatalogExample = ({
  namespace,
  exampleId,
}: NamespaceParameter & { exampleId: string }): string => {
  return withPrefix('/(app)/namespaces/[namespace]/catalog/[exampleId]', {
    namespace,
    exampleId: encodeURIForSvelte(exampleId),
  });
};

export const routeForNexusEndpoint = (id: string): string => {
  return withPrefix('/(app)/nexus/[id]', { id });
};

export const routeForNexusEndpointEdit = (id: string): string => {
  return withPrefix('/(app)/nexus/[id]/edit', { id });
};

export const routeForNexusEndpointCreate = (): string => {
  return withPrefix('/(app)/nexus/create', {});
};

export const routeForNamespace = ({
  namespace,
}: NamespaceParameter): string => {
  return withPrefix('/(app)/namespaces/[namespace]', { namespace });
};

export const routeForNamespaceSelector = (): string => {
  return withPrefix('/(app)/select-namespace', {});
};

export const routeForWorkflows = (parameters: NamespaceParameter): string => {
  return `${routeForNamespace(parameters)}/workflows`;
};

export const routeForStandaloneActivities = (
  parameters: NamespaceParameter,
): string => {
  return `${routeForNamespace(parameters)}/activities`;
};

export const routeForStandaloneActivitiesWithQuery = (
  parameters: NamespaceParameter,
  queryString: string,
): string => {
  const params = new URLSearchParams();
  params.set('query', queryString);

  return toURL(routeForStandaloneActivities(parameters), params);
};

export const routeForStartStandaloneActivity = (
  parameters: NamespaceParameter & Partial<StartActivityExecutionQueryParams>,
): string => {
  const params = {
    activityId: parameters.activityId ?? '',
    activityType: parameters.activityType ?? '',
    scheduleToCloseTimeout: parameters.scheduleToCloseTimeout ?? '',
    startToCloseTimeout: parameters.startToCloseTimeout ?? '',
    taskQueue: parameters.taskQueue ?? '',
    runId: parameters.runId ?? '',
  };
  return toURL(`${routeForStandaloneActivities(parameters)}/start`, params);
};

const routeForStandaloneActivityBase = (
  parameters: NamespaceParameter & { activityId: string; runId: string },
): string => {
  const activityId = encodeURIForSvelte(parameters.activityId);

  return `${routeForStandaloneActivities(parameters)}/${activityId}/${parameters.runId}`;
};

export const routeForStandaloneActivityDetails = (
  parameters: NamespaceParameter & { activityId: string; runId: string },
): string => {
  return `${routeForStandaloneActivityBase(parameters)}/details`;
};

export const routeForStandaloneActivityWorkers = (
  parameters: NamespaceParameter & { activityId: string; runId: string },
): string => {
  return `${routeForStandaloneActivityBase(parameters)}/workers`;
};

export const routeForStandaloneActivitySearchAttributes = (
  parameters: NamespaceParameter & { activityId: string; runId: string },
): string => {
  return `${routeForStandaloneActivityBase(parameters)}/search-attributes`;
};

export const routeForStandaloneActivityMetadata = (
  parameters: NamespaceParameter & { activityId: string; runId: string },
): string => {
  return `${routeForStandaloneActivityBase(parameters)}/metadata`;
};

export const routeForStandaloneNexusOperations = (
  parameters: NamespaceParameter,
): string => {
  return `${routeForNamespace(parameters)}/nexus-operations`;
};

export const routeForStandaloneNexusOperationsWithQuery = (
  parameters: NamespaceParameter,
  queryString: string,
): string => {
  const params = new URLSearchParams();
  params.set('query', queryString);

  return toURL(routeForStandaloneNexusOperations(parameters), params);
};

export const routeForStartStandaloneNexusOperation = (
  parameters: NamespaceParameter & Partial<StartNexusOperationQueryParams>,
): string => {
  const params = {
    operationId: parameters.operationId ?? '',
    endpoint: parameters.endpoint ?? '',
    service: parameters.service ?? '',
    operation: parameters.operation ?? '',
    runId: parameters.runId ?? '',
  };
  return toURL(
    `${routeForStandaloneNexusOperations(parameters)}/start`,
    params,
  );
};

const routeForStandaloneNexusOperationBase = (
  parameters: NamespaceParameter & { operationId: string; runId: string },
): string => {
  const operationId = encodeURIForSvelte(parameters.operationId);

  return `${routeForStandaloneNexusOperations(parameters)}/${operationId}/${parameters.runId}`;
};

export const routeForStandaloneNexusOperationDetails = (
  parameters: NamespaceParameter & { operationId: string; runId: string },
): string => {
  return `${routeForStandaloneNexusOperationBase(parameters)}/details`;
};

export const routeForStandaloneNexusOperationSearchAttributes = (
  parameters: NamespaceParameter & { operationId: string; runId: string },
): string => {
  return `${routeForStandaloneNexusOperationBase(parameters)}/search-attributes`;
};

export const routeForStandaloneNexusOperationMetadata = (
  parameters: NamespaceParameter & { operationId: string; runId: string },
): string => {
  return `${routeForStandaloneNexusOperationBase(parameters)}/metadata`;
};

export const routeForStandaloneNexusOperationCallbacks = ({
  queryParams,
  ...parameters
}: NamespaceParameter & {
  operationId: string;
  runId: string;
  queryParams?: Record<string, string>;
}): string => {
  return toURL(
    `${routeForStandaloneNexusOperationBase(parameters)}/callbacks`,
    queryParams,
  );
};

type StartWorkflowParameters = NamespaceParameter &
  Partial<{
    workflowId: string;
    runId: string;
    taskQueue: string;
    workflowType: string;
  }>;
export const routeForWorkflowStart = ({
  namespace,
  workflowId,
  runId,
  taskQueue,
  workflowType,
}: StartWorkflowParameters): string => {
  return toURL(`${routeForNamespace({ namespace })}/workflows/start-workflow`, {
    workflowId: workflowId || '',
    runId: runId || '',
    taskQueue: taskQueue || '',
    workflowType: workflowType || '',
  });
};

export const routeForWorkflowsWithQuery = ({
  namespace,
  query,
  page,
}: QueryParameters): string | undefined => {
  if (!BROWSER) {
    return undefined;
  }

  return toURL(routeForWorkflows({ namespace }), {
    query: query ?? '',
    ...(page && { page }),
  });
};

export const routeForArchivalWorkflows = (
  parameters: NamespaceParameter,
): string => {
  return `${routeForNamespace(parameters)}/archival`;
};

export const baseRouteForWorkflow = ({
  workflow,
  run,
  ...parameters
}: WorkflowParameters): string => {
  const id = encodeURIForSvelte(workflow);

  return `${routeForWorkflows(parameters)}/${id}/${run}`;
};

export const routeForSchedules = (parameters: NamespaceParameter): string => {
  return `${routeForNamespace(parameters)}/schedules`;
};

export const routeForSchedulesWithQuery = ({
  namespace,
  query,
  page,
}: QueryParameters): string | undefined => {
  if (!BROWSER) {
    return undefined;
  }

  return toURL(routeForSchedules({ namespace }), {
    query: query ?? '',
    ...(page && { page }),
  });
};

export const routeForScheduleCreate = ({
  namespace,
}: NamespaceParameter): string => {
  return `${routeForSchedules({ namespace })}/create`;
};

export const routeForSchedule = ({
  scheduleId,
  namespace,
}: ScheduleParameters): string => {
  const id = encodeURIForSvelte(scheduleId);

  return `${routeForSchedules({ namespace })}/${id}`;
};

export const routeForScheduleEdit = ({
  scheduleId,
  namespace,
}: ScheduleParameters): string => {
  const id = encodeURIForSvelte(scheduleId);

  return `${routeForSchedules({ namespace })}/${id}/edit`;
};

export const routeForArchivalEventHistory = ({
  workflow,
  run,
  ...parameters
}: WorkflowParameters): string => {
  const id = encodeURIForSvelte(workflow);
  return `${routeForArchivalWorkflows(parameters)}/${id}/${run}/history`;
};

export const routeForEventHistory = ({
  queryParams,
  archival,
  ...parameters
}: EventHistoryParameters & { archival?: boolean }): string => {
  if (archival) return toURL(routeForArchivalEventHistory(parameters));
  const eventHistoryPath = `${baseRouteForWorkflow(parameters)}/history`;
  return toURL(`${eventHistoryPath}`, queryParams);
};

export const routeForEventHistoryEvent = ({
  eventId,
  requestId,
  ...parameters
}: EventParameters): string => {
  return `${baseRouteForWorkflow(parameters)}/history/events/${eventId || requestId}`;
};

export const routeForTimeline = ({
  queryParams,
  archival,
  ...parameters
}: WorkflowParameters & {
  queryParams?: Record<string, string>;
  archival?: boolean;
}): string => {
  if (archival) return toURL(routeForArchivalEventHistory(parameters));
  const path = `${baseRouteForWorkflow(parameters)}/timeline`;
  return toURL(path, queryParams);
};

export const routeForWorkflow = ({
  queryParams,
  ...parameters
}: EventHistoryParameters & { archival?: boolean }): string => {
  if (!BROWSER) return routeForTimeline({ ...parameters, queryParams });

  const view = get(workflowViewPreference);
  const sort = get(eventFilterSort);
  const params: Record<string, string> = {
    ...(sort !== 'descending' && { sort }),
    ...queryParams,
  };

  const hasParams = Object.keys(params).length > 0;

  if (view === 'history') {
    return routeForEventHistory({
      ...parameters,
      ...(hasParams && { queryParams: params }),
    });
  }
  return routeForTimeline({
    ...parameters,
    ...(hasParams && { queryParams: params }),
  });
};

export const routeForWorkflowExecutionChain = ({
  namespace,
  workflow,
  firstRunId,
}: NamespaceParameter & {
  workflow: string;
  firstRunId: string;
}): string => {
  const id = encodeURIForSvelte(workflow);
  return `${routeForWorkflows({ namespace })}/${id}/chains/${firstRunId}`;
};

export const routeForWorkers = (parameters: NamespaceParameter): string => {
  return `${routeForNamespace({ namespace: parameters.namespace })}/workers`;
};

export const routeForWorkersWithQuery = ({
  namespace,
  query,
  page,
}: QueryParameters): string | undefined => {
  if (!BROWSER) {
    return undefined;
  }

  return toURL(routeForWorkers({ namespace }), {
    query: query ?? '',
    ...(page && { page }),
  });
};

export const routeForWorkflowWorkers = (
  parameters: WorkflowParameters,
): string => {
  return `${baseRouteForWorkflow(parameters)}/workers`;
};

export const routeForWorkerDeployments = ({
  namespace,
}: {
  namespace: string;
}): string => {
  return withPrefix('/(app)/namespaces/[namespace]/workers/deployments', {
    namespace,
  });
};

export const routeForWorkerInstance = ({
  namespace,
  workerInstanceKey,
}: {
  namespace: string;
  workerInstanceKey: string;
}): string => {
  const workerInstanceKeyEncoded = encodeURIForSvelte(workerInstanceKey);
  return withPrefix(
    '/(app)/namespaces/[namespace]/workers/[workerInstanceKey]',
    {
      namespace,
      workerInstanceKey: workerInstanceKeyEncoded,
    },
  );
};

export const routeForWorkerDeployment = ({
  namespace,
  deployment,
}: {
  namespace: string;
  deployment: string;
}): string => {
  const deploymentName = encodeURIForSvelte(deployment);
  return withPrefix(
    '/(app)/namespaces/[namespace]/workers/deployments/[deployment]',
    {
      namespace,
      deployment: deploymentName,
    },
  );
};

export const routeForWorkerDeploymentVersion = ({
  namespace,
  deployment,
  version,
}: {
  namespace: string;
  deployment: string;
  version: string;
}): string => {
  return `${routeForWorkerDeployment({
    namespace,
    deployment,
  })}/version/${version}`;
};

export const routeForWorkerDeploymentVersionCreate = ({
  namespace,
  deployment,
}: {
  namespace: string;
  deployment: string;
}): string => {
  const deploymentName = encodeURIForSvelte(deployment);
  return withPrefix(
    '/(app)/namespaces/[namespace]/workers/deployments/[deployment]/versions/create',
    {
      namespace,
      deployment: deploymentName,
    },
  );
};

export const routeForWorkerDeploymentVersionEdit = ({
  namespace,
  deployment,
  buildId,
}: {
  namespace: string;
  deployment: string;
  buildId: string;
}): string => {
  const deploymentName = encodeURIForSvelte(deployment);
  const buildIdEncoded = encodeURIForSvelte(buildId);
  return withPrefix(
    '/(app)/namespaces/[namespace]/workers/deployments/[deployment]/versions/[buildId]/edit',
    {
      namespace,
      deployment: deploymentName,
      buildId: buildIdEncoded,
    },
  );
};

export const routeForWorkerDeploymentCreate = ({
  namespace,
}: {
  namespace: string;
}): string => {
  return withPrefix(
    '/(app)/namespaces/[namespace]/workers/deployments/create',
    {
      namespace,
    },
  );
};

export const routeForRelationships = (
  parameters: WorkflowParameters,
): string => {
  return `${baseRouteForWorkflow(parameters)}/relationships`;
};

export const routeForTaskQueue = (parameters: TaskQueueParameters): string => {
  const queue = encodeURIForSvelte(parameters.queue);

  return `${routeForNamespace({
    namespace: parameters.namespace,
  })}/task-queues/${queue}`;
};

export const routeForCallStack = (parameters: WorkflowParameters): string => {
  return `${baseRouteForWorkflow(parameters)}/call-stack`;
};

export const routeForWorkflowQuery = (
  parameters: WorkflowParameters,
): string => {
  return `${baseRouteForWorkflow(parameters)}/query`;
};

export const routeForUserMetadata = (
  parameters: WorkflowParameters,
): string => {
  return `${baseRouteForWorkflow(parameters)}/user-metadata`;
};

export const routeForWorkflowSearchAttributes = (
  parameters: WorkflowParameters,
): string => {
  return `${baseRouteForWorkflow(parameters)}/search-attributes`;
};

export const routeForWorkflowMemo = (
  parameters: WorkflowParameters,
): string => {
  return `${baseRouteForWorkflow(parameters)}/memo`;
};

export const routeForWorkflowUpdate = (
  parameters: WorkflowParameters,
): string => {
  return `${baseRouteForWorkflow(parameters)}/update`;
};

export const routeForPendingActivities = (
  parameters: WorkflowParameters,
): string => {
  return `${baseRouteForWorkflow(parameters)}/pending-activities`;
};

export const routeForNexusLinks = (parameters: WorkflowParameters): string => {
  return `${baseRouteForWorkflow(parameters)}/nexus-links`;
};

export const routeForAuthentication = (
  parameters: AuthenticationParameters,
): string => {
  const { settings, searchParams: currentSearchParams, originUrl } = parameters;

  const login = new URL(resolve('/auth/sso', {}), settings.baseUrl);
  let opts = settings.auth.options ?? [];

  opts = [...opts, 'returnUrl'];

  opts.forEach((option) => {
    if (!currentSearchParams) return;
    const searchParam = currentSearchParams.get(option);
    if (searchParam) {
      login.searchParams.set(option, searchParam);
    }
  });

  if (!login.searchParams.get('returnUrl') && originUrl) {
    login.searchParams.set('returnUrl', originUrl);
  }

  return login.toString();
};

export const routeForLoginPage = (error = '', isBrowser = BROWSER): string => {
  if (isBrowser) {
    const login = new URL(
      resolveRoute('/(login)/login'),
      window.location.origin,
    );
    login.searchParams.set('returnUrl', window.location.href);
    if (error) {
      login.searchParams.set('error', error);
    }
    return login.toString();
  }

  return resolveRoute('/(login)/login');
};

export const routeForAuthenticationRedirect = (
  settings: Settings,
  currentUrl?: URL,
): string => {
  if (settings.auth.redirectToProvider) {
    return routeForAuthentication({
      settings,
      searchParams: currentUrl?.searchParams,
      originUrl: currentUrl?.href,
    });
  }

  return routeForLoginPage();
};

export const routeForEventHistoryImport = (
  namespace?: string,
  view?: EventView,
): string => {
  if (namespace && view) {
    return withPrefix(
      `/(app)/import/events/[namespace]/[workflow]/[run]/history/${view}`,
      {
        namespace,
        workflow: 'workflow',
        run: 'run',
      },
    );
  }
  return withPrefix('/(app)/import/events', {});
};

export const routeForBatchOperations = ({
  namespace,
}: {
  namespace: string;
}): string => {
  return withPrefix('/(app)/namespaces/[namespace]/batch-operations', {
    namespace,
  });
};

export const routeForBatchOperation = ({
  namespace,
  jobId,
}: {
  namespace: string;
  jobId: string;
}): string => {
  const jId = encodeURIForSvelte(jobId);

  return withPrefix('/(app)/namespaces/[namespace]/batch-operations/[jobId]', {
    namespace,
    jobId: jId,
  });
};

export const hasParameters =
  <T extends Record<string, string | Record<string, string>>>(
    ...required: string[]
  ) =>
  (
    parameters: Record<string, string | Record<string, string>>,
  ): parameters is T => {
    for (const parameter of required) {
      if (!parameters[parameter]) return false;
    }
    return true;
  };

export const isNamespaceParameter =
  hasParameters<NamespaceParameter>('namespace');

export const isWorkflowParameters = hasParameters<WorkflowParameters>(
  'namespace',
  'workflow',
  'run',
);

export const isEventHistoryParameters = hasParameters<EventHistoryParameters>(
  'namespace',
  'workflow',
  'run',
  'view',
  'queryParams',
);

export const isEventParameters = hasParameters<EventParameters>(
  'namespace',
  'workflow',
  'run',
  'eventId',
);
