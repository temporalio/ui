import { afterEach, describe, expect, it } from 'vitest';

import { basePath } from '$lib/utilities/resolve-path';

import { initCoreProvider } from './core-provider';
import * as routeForModule from './route-for';
import {
  routeForAgents,
  routeForArchivalEventHistory,
  routeForArchivalWorkflows,
  routeForAuthentication,
  routeForAuthenticationRedirect,
  routeForBatchOperation,
  routeForBatchOperations,
  routeForCallStack,
  routeForCatalog,
  routeForCatalogExample,
  routeForEventHistory,
  routeForEventHistoryEvent,
  routeForEventHistoryImport,
  routeForLoginPage,
  routeForNamespace,
  routeForNamespaces,
  routeForNamespaceSelector,
  routeForNexus,
  routeForNexusEndpoint,
  routeForNexusEndpointCreate,
  routeForNexusEndpointEdit,
  routeForNexusLinks,
  routeForPendingActivities,
  routeForRelationships,
  routeForSchedule,
  routeForScheduleCreate,
  routeForScheduleEdit,
  routeForSchedules,
  routeForSchedulesWithQuery,
  routeForStandaloneActivities,
  routeForStandaloneActivitiesWithQuery,
  routeForStandaloneActivityDetails,
  routeForStandaloneActivityMetadata,
  routeForStandaloneActivitySearchAttributes,
  routeForStandaloneActivityWorkers,
  routeForStandaloneNexusOperationCallbacks,
  routeForStandaloneNexusOperationDetails,
  routeForStandaloneNexusOperationMetadata,
  routeForStandaloneNexusOperations,
  routeForStandaloneNexusOperationSearchAttributes,
  routeForStandaloneNexusOperationsWithQuery,
  routeForStartStandaloneActivity,
  routeForStartStandaloneNexusOperation,
  routeForTaskQueue,
  routeForTimeline,
  routeForUserMetadata,
  routeForWorkerDeployment,
  routeForWorkerDeploymentCreate,
  routeForWorkerDeployments,
  routeForWorkerDeploymentVersion,
  routeForWorkerDeploymentVersionCreate,
  routeForWorkerDeploymentVersionEdit,
  routeForWorkerInstance,
  routeForWorkers,
  routeForWorkersWithQuery,
  routeForWorkflow,
  routeForWorkflowExecutionChain,
  routeForWorkflowMemo,
  routeForWorkflowQuery,
  routeForWorkflows,
  routeForWorkflowSearchAttributes,
  routeForWorkflowStart,
  routeForWorkflowsWithQuery,
  routeForWorkflowUpdate,
  routeForWorkflowWorkers,
} from './route-for';

describe('routeFor functions should resolve the base path exactly once', () => {
  const namespaceParams = { namespace: 'default' };
  const workflowParams = {
    namespace: 'default',
    workflow: 'wf-id',
    run: 'run-id',
  };
  const scheduleParams = { namespace: 'default', scheduleId: 'sched-1' };

  const activityParams = {
    namespace: 'default',
    activityId: 'act-1',
    runId: 'run-1',
  };

  const nexusOperationParams = {
    namespace: 'default',
    operationId: 'op-1',
  };

  const cases: [string, () => string | undefined][] = [
    ['routeForNamespaces', () => routeForNamespaces()],
    ['routeForNexus', () => routeForNexus()],
    [
      'routeForCatalogExample',
      () =>
        routeForCatalogExample({
          ...namespaceParams,
          exampleId: 'example-id',
        }),
    ],
    ['routeForCatalog', () => routeForCatalog(namespaceParams)],
    ['routeForNexusEndpoint', () => routeForNexusEndpoint('ep-1')],
    ['routeForNexusEndpointEdit', () => routeForNexusEndpointEdit('ep-1')],
    ['routeForNexusEndpointCreate', () => routeForNexusEndpointCreate()],
    ['routeForNamespace', () => routeForNamespace(namespaceParams)],
    ['routeForNamespaceSelector', () => routeForNamespaceSelector()],
    ['routeForAgents', () => routeForAgents(namespaceParams)],
    ['routeForWorkflows', () => routeForWorkflows(namespaceParams)],
    [
      'routeForArchivalWorkflows',
      () => routeForArchivalWorkflows(namespaceParams),
    ],
    ['routeForWorkflow', () => routeForWorkflow(workflowParams)],
    ['routeForSchedules', () => routeForSchedules(namespaceParams)],
    ['routeForScheduleCreate', () => routeForScheduleCreate(namespaceParams)],
    ['routeForSchedule', () => routeForSchedule(scheduleParams)],
    ['routeForScheduleEdit', () => routeForScheduleEdit(scheduleParams)],
    [
      'routeForArchivalEventHistory',
      () => routeForArchivalEventHistory(workflowParams),
    ],
    [
      'routeForEventHistoryEvent',
      () => routeForEventHistoryEvent({ ...workflowParams, eventId: '1' }),
    ],
    ['routeForEventHistory', () => routeForEventHistory(workflowParams)],
    ['routeForTimeline', () => routeForTimeline(workflowParams)],
    [
      'routeForWorkflowExecutionChain',
      () =>
        routeForWorkflowExecutionChain({
          namespace: 'default',
          workflow: 'wf-id',
          firstRunId: 'first-run-id',
        }),
    ],
    ['routeForWorkers', () => routeForWorkers(namespaceParams)],
    [
      'routeForWorkerDeployments',
      () => routeForWorkerDeployments(namespaceParams),
    ],
    [
      'routeForWorkerDeployment',
      () =>
        routeForWorkerDeployment({
          namespace: 'default',
          deployment: 'dep-1',
        }),
    ],
    [
      'routeForWorkerDeploymentVersion',
      () =>
        routeForWorkerDeploymentVersion({
          namespace: 'default',
          deployment: 'dep-1',
          version: 'v1',
        }),
    ],
    ['routeForRelationships', () => routeForRelationships(workflowParams)],
    [
      'routeForTaskQueue',
      () => routeForTaskQueue({ namespace: 'default', queue: 'q-1' }),
    ],
    ['routeForCallStack', () => routeForCallStack(workflowParams)],
    ['routeForWorkflowQuery', () => routeForWorkflowQuery(workflowParams)],
    ['routeForUserMetadata', () => routeForUserMetadata(workflowParams)],
    [
      'routeForWorkflowSearchAttributes',
      () => routeForWorkflowSearchAttributes(workflowParams),
    ],
    ['routeForWorkflowMemo', () => routeForWorkflowMemo(workflowParams)],
    ['routeForWorkflowUpdate', () => routeForWorkflowUpdate(workflowParams)],
    [
      'routeForPendingActivities',
      () => routeForPendingActivities(workflowParams),
    ],
    ['routeForNexusLinks', () => routeForNexusLinks(workflowParams)],
    ['routeForEventHistoryImport', () => routeForEventHistoryImport()],
    ['routeForBatchOperations', () => routeForBatchOperations(namespaceParams)],
    [
      'routeForBatchOperation',
      () => routeForBatchOperation({ namespace: 'default', jobId: 'job-1' }),
    ],
    [
      'routeForStandaloneActivities',
      () => routeForStandaloneActivities(namespaceParams),
    ],
    [
      'routeForStandaloneActivitiesWithQuery',
      () =>
        routeForStandaloneActivitiesWithQuery(namespaceParams, 'test-query'),
    ],
    [
      'routeForStartStandaloneActivity',
      () => routeForStartStandaloneActivity(namespaceParams),
    ],
    [
      'routeForStandaloneActivityDetails',
      () => routeForStandaloneActivityDetails(activityParams),
    ],
    [
      'routeForStandaloneActivityWorkers',
      () => routeForStandaloneActivityWorkers(activityParams),
    ],
    [
      'routeForStandaloneActivitySearchAttributes',
      () => routeForStandaloneActivitySearchAttributes(activityParams),
    ],
    [
      'routeForStandaloneActivityMetadata',
      () => routeForStandaloneActivityMetadata(activityParams),
    ],
    [
      'routeForStandaloneNexusOperations',
      () => routeForStandaloneNexusOperations(namespaceParams),
    ],
    [
      'routeForStandaloneNexusOperationsWithQuery',
      () =>
        routeForStandaloneNexusOperationsWithQuery(
          namespaceParams,
          'test-query',
        ),
    ],
    [
      'routeForStartStandaloneNexusOperation',
      () => routeForStartStandaloneNexusOperation(namespaceParams),
    ],
    [
      'routeForStandaloneNexusOperationDetails',
      () => routeForStandaloneNexusOperationDetails(nexusOperationParams),
    ],
    [
      'routeForStandaloneNexusOperationSearchAttributes',
      () =>
        routeForStandaloneNexusOperationSearchAttributes(nexusOperationParams),
    ],
    [
      'routeForStandaloneNexusOperationMetadata',
      () => routeForStandaloneNexusOperationMetadata(nexusOperationParams),
    ],
    [
      'routeForStandaloneNexusOperationCallbacks',
      () => routeForStandaloneNexusOperationCallbacks(nexusOperationParams),
    ],
    [
      'routeForWorkflowStart',
      () => routeForWorkflowStart({ namespace: 'default' }),
    ],
    [
      'routeForWorkflowsWithQuery',
      () => routeForWorkflowsWithQuery({ namespace: 'default', query: 'test' }),
    ],
    [
      'routeForSchedulesWithQuery',
      () =>
        routeForSchedulesWithQuery({
          namespace: 'default',
          query: 'ScheduleTag="s1"',
          page: '2',
        }),
    ],
    [
      'routeForAuthentication',
      () =>
        routeForAuthentication({
          settings: { auth: {}, baseUrl: 'https://example.com' },
          searchParams: new URLSearchParams(),
        }),
    ],
    [
      'routeForAuthenticationRedirect',
      () =>
        routeForAuthenticationRedirect(
          {
            auth: { redirectToProvider: true },
            baseUrl: 'https://example.com',
          },
          new URL('https://example.com/namespaces/default/workflows'),
        ),
    ],
    ['routeForLoginPage', () => routeForLoginPage('', false)],
    ['routeForWorkflowWorkers', () => routeForWorkflowWorkers(workflowParams)],
    [
      'routeForWorkerInstance',
      () =>
        routeForWorkerInstance({
          namespace: 'default',
          workerInstanceKey: 'worker-1',
        }),
    ],
    [
      'routeForWorkersWithQuery',
      () => routeForWorkersWithQuery({ namespace: 'default', query: 'test' }),
    ],
    [
      'routeForWorkerDeploymentCreate',
      () => routeForWorkerDeploymentCreate(namespaceParams),
    ],
    [
      'routeForWorkerDeploymentVersionCreate',
      () =>
        routeForWorkerDeploymentVersionCreate({
          namespace: 'default',
          deployment: 'test-deployment',
        }),
    ],
    [
      'routeForWorkerDeploymentVersionEdit',
      () =>
        routeForWorkerDeploymentVersionEdit({
          namespace: 'default',
          deployment: 'test-deployment',
          buildId: 'v1',
        }),
    ],
  ];

  it.each(cases)('%s should resolve the base path', (_name, fn) => {
    const result = fn();
    expect(typeof result).toBe('string');
    expect(result?.length).toBeGreaterThan(0);
    expect(result).toMatch(new RegExp(`${basePath()}`));
    expect(result).not.toMatch(new RegExp(`${basePath()}${basePath()}`));
  });

  it('should have a test case for every exported routeFor function', () => {
    const testedNames = new Set(cases.map(([name]) => name));
    const exportedRouteForFunctions = Object.keys(routeForModule).filter(
      (key) =>
        key.startsWith('routeFor') &&
        typeof routeForModule[key as keyof typeof routeForModule] ===
          'function',
    );

    const missing = exportedRouteForFunctions.filter(
      (name) => !testedNames.has(name),
    );
    if (missing.length > 0) {
      throw new Error(
        `Missing base path test cases for: ${missing.join(', ')}. Add them to the cases array above.`,
      );
    }
  });
});

describe('routeFor functions with prefix should resolve base + prefix correctly', () => {
  const prefix = '/projects/my-project';

  const namespaceParams = { namespace: 'default' };
  const workflowParams = {
    namespace: 'default',
    workflow: 'wf-id',
    run: 'run-id',
  };
  const scheduleParams = { namespace: 'default', scheduleId: 'sched-1' };
  const activityParams = {
    namespace: 'default',
    activityId: 'act-1',
    runId: 'run-1',
  };

  const nexusOperationParams = {
    namespace: 'default',
    operationId: 'op-1',
  };

  afterEach(() => {
    initCoreProvider({
      getAccessToken: async () => '',
      getRoutePrefix: () => '',
    });
  });

  const prefixedCases: [string, () => string | undefined][] = [
    ['routeForNamespaces', () => routeForNamespaces()],
    ['routeForNexus', () => routeForNexus()],
    ['routeForNexusEndpoint', () => routeForNexusEndpoint('ep-1')],
    ['routeForNexusEndpointEdit', () => routeForNexusEndpointEdit('ep-1')],
    ['routeForNexusEndpointCreate', () => routeForNexusEndpointCreate()],
    ['routeForNamespace', () => routeForNamespace(namespaceParams)],
    ['routeForNamespaceSelector', () => routeForNamespaceSelector()],
    ['routeForAgents', () => routeForAgents(namespaceParams)],
    ['routeForWorkflows', () => routeForWorkflows(namespaceParams)],
    [
      'routeForArchivalWorkflows',
      () => routeForArchivalWorkflows(namespaceParams),
    ],
    ['routeForWorkflow', () => routeForWorkflow(workflowParams)],
    ['routeForSchedules', () => routeForSchedules(namespaceParams)],
    ['routeForScheduleCreate', () => routeForScheduleCreate(namespaceParams)],
    ['routeForSchedule', () => routeForSchedule(scheduleParams)],
    ['routeForScheduleEdit', () => routeForScheduleEdit(scheduleParams)],
    [
      'routeForArchivalEventHistory',
      () => routeForArchivalEventHistory(workflowParams),
    ],
    [
      'routeForEventHistoryEvent',
      () => routeForEventHistoryEvent({ ...workflowParams, eventId: '1' }),
    ],
    ['routeForEventHistory', () => routeForEventHistory(workflowParams)],
    ['routeForTimeline', () => routeForTimeline(workflowParams)],
    [
      'routeForWorkflowExecutionChain',
      () =>
        routeForWorkflowExecutionChain({
          namespace: 'default',
          workflow: 'wf-id',
          firstRunId: 'first-run-id',
        }),
    ],
    ['routeForWorkers', () => routeForWorkers(workflowParams)],
    [
      'routeForWorkerDeployments',
      () => routeForWorkerDeployments(namespaceParams),
    ],
    [
      'routeForWorkerDeployment',
      () =>
        routeForWorkerDeployment({
          namespace: 'default',
          deployment: 'dep-1',
        }),
    ],
    [
      'routeForWorkerDeploymentVersion',
      () =>
        routeForWorkerDeploymentVersion({
          namespace: 'default',
          deployment: 'dep-1',
          version: 'v1',
        }),
    ],
    ['routeForRelationships', () => routeForRelationships(workflowParams)],
    [
      'routeForTaskQueue',
      () => routeForTaskQueue({ namespace: 'default', queue: 'q-1' }),
    ],
    ['routeForCallStack', () => routeForCallStack(workflowParams)],
    ['routeForWorkflowQuery', () => routeForWorkflowQuery(workflowParams)],
    ['routeForUserMetadata', () => routeForUserMetadata(workflowParams)],
    [
      'routeForWorkflowSearchAttributes',
      () => routeForWorkflowSearchAttributes(workflowParams),
    ],
    ['routeForWorkflowMemo', () => routeForWorkflowMemo(workflowParams)],
    ['routeForWorkflowUpdate', () => routeForWorkflowUpdate(workflowParams)],
    [
      'routeForPendingActivities',
      () => routeForPendingActivities(workflowParams),
    ],
    ['routeForNexusLinks', () => routeForNexusLinks(workflowParams)],
    ['routeForEventHistoryImport', () => routeForEventHistoryImport()],
    ['routeForBatchOperations', () => routeForBatchOperations(namespaceParams)],
    [
      'routeForBatchOperation',
      () => routeForBatchOperation({ namespace: 'default', jobId: 'job-1' }),
    ],
    [
      'routeForStandaloneActivities',
      () => routeForStandaloneActivities(namespaceParams),
    ],
    [
      'routeForStandaloneActivitiesWithQuery',
      () =>
        routeForStandaloneActivitiesWithQuery(namespaceParams, 'test-query'),
    ],
    [
      'routeForStartStandaloneActivity',
      () => routeForStartStandaloneActivity(namespaceParams),
    ],
    [
      'routeForStandaloneActivityDetails',
      () => routeForStandaloneActivityDetails(activityParams),
    ],
    [
      'routeForStandaloneActivityWorkers',
      () => routeForStandaloneActivityWorkers(activityParams),
    ],
    [
      'routeForStandaloneActivitySearchAttributes',
      () => routeForStandaloneActivitySearchAttributes(activityParams),
    ],
    [
      'routeForStandaloneActivityMetadata',
      () => routeForStandaloneActivityMetadata(activityParams),
    ],
    [
      'routeForStandaloneNexusOperations',
      () => routeForStandaloneNexusOperations(namespaceParams),
    ],
    [
      'routeForStandaloneNexusOperationsWithQuery',
      () =>
        routeForStandaloneNexusOperationsWithQuery(
          namespaceParams,
          'test-query',
        ),
    ],
    [
      'routeForStartStandaloneNexusOperation',
      () => routeForStartStandaloneNexusOperation(namespaceParams),
    ],
    [
      'routeForStandaloneNexusOperationDetails',
      () => routeForStandaloneNexusOperationDetails(nexusOperationParams),
    ],
    [
      'routeForStandaloneNexusOperationSearchAttributes',
      () =>
        routeForStandaloneNexusOperationSearchAttributes(nexusOperationParams),
    ],
    [
      'routeForStandaloneNexusOperationMetadata',
      () => routeForStandaloneNexusOperationMetadata(nexusOperationParams),
    ],
    [
      'routeForStandaloneNexusOperationCallbacks',
      () => routeForStandaloneNexusOperationCallbacks(nexusOperationParams),
    ],
    [
      'routeForWorkflowStart',
      () => routeForWorkflowStart({ namespace: 'default' }),
    ],
    [
      'routeForWorkflowsWithQuery',
      () => routeForWorkflowsWithQuery({ namespace: 'default', query: 'test' }),
    ],
    [
      'routeForSchedulesWithQuery',
      () =>
        routeForSchedulesWithQuery({
          namespace: 'default',
          query: 'ScheduleTag="s1"',
          page: '2',
        }),
    ],
  ];

  const authCases: [string, () => string | undefined][] = [
    [
      'routeForAuthentication',
      () =>
        routeForAuthentication({
          settings: { auth: {}, baseUrl: 'https://example.com' },
          searchParams: new URLSearchParams(),
        }),
    ],
    [
      'routeForAuthenticationRedirect',
      () =>
        routeForAuthenticationRedirect(
          {
            auth: { redirectToProvider: true },
            baseUrl: 'https://example.com',
          },
          new URL('https://example.com/namespaces/default/workflows'),
        ),
    ],
    ['routeForLoginPage', () => routeForLoginPage('', false)],
  ];

  it.each(prefixedCases)(
    '%s should include base + prefix when prefix is set',
    (_name, fn) => {
      initCoreProvider({
        getAccessToken: async () => '',
        getRoutePrefix: () => prefix,
      });
      const result = fn();
      expect(typeof result).toBe('string');
      expect(result).toMatch(new RegExp(`^${basePath()}${prefix}`));
      expect(result).not.toMatch(
        new RegExp(`${basePath()}${prefix}${basePath()}${prefix}`),
      );
    },
  );

  it.each(prefixedCases)(
    '%s should insert prefix between base and route without altering the rest',
    (_name, fn) => {
      initCoreProvider({
        getAccessToken: async () => '',
        getRoutePrefix: () => '',
      });
      const unprefixed = fn();
      if (unprefixed === undefined) return;

      initCoreProvider({
        getAccessToken: async () => '',
        getRoutePrefix: () => prefix,
      });
      const prefixed = fn();

      expect(prefixed).toBe(
        `${basePath()}${prefix}${unprefixed.slice(basePath().length)}`,
      );
    },
  );

  it.each(authCases)(
    '%s should NOT include prefix (auth routes excluded)',
    (_name, fn) => {
      initCoreProvider({
        getAccessToken: async () => '',
        getRoutePrefix: () => prefix,
      });
      const result = fn();
      expect(typeof result).toBe('string');
      expect(result).not.toContain(prefix);
    },
  );
});
