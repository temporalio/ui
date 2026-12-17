import type { Page } from '@playwright/test';

export const NAMESPACE_API = /\/api\/v1\/namespaces\/[^/]+(\?.*)?$/;

const MOCK_ARCHIVED_NAMESPACE = {
  namespaceInfo: {
    name: 'some-archived-namespace',
    state: 'Registered',
    description: '',
    ownerEmail: '',
    data: {},
    id: '5411056f-9bd0-4b4e-90fa-e88e3031a0d0',
  },
  config: {
    workflowExecutionRetentionTtl: '259200s',
    badBinaries: {
      binaries: {},
    },
    historyArchivalState: 'Enabled',
    historyArchivalUri: '',
    visibilityArchivalState: 'Enabled',
    visibilityArchivalUri: '',
  },
  replicationConfig: {
    activeClusterName: 'active',
    clusters: [
      {
        clusterName: 'active',
      },
    ],
    state: 'Unspecified',
  },
  failoverVersion: '0',
  isGlobalNamespace: false,
};

const MOCK_DEFAULT_NAMESPACE = {
  namespaceInfo: {
    name: 'default',
    state: 'Registered',
    description: '',
    ownerEmail: '',
    data: {},
    id: 'bbe0d4ea-c682-4c5a-bc4b-fadb8e8c8bfe',
    supportsSchedules: true,
    capabilities: {
      standaloneActivities: true,
      workerHeartbeats: true,
      standaloneActivityStartDelay: true,
      standaloneActivityBatchOperations: true,
      standaloneActivityOperatorCommands: true,
    },
  },
  config: {
    workflowExecutionRetentionTtl: '86400s',
    badBinaries: {
      binaries: {},
    },
    historyArchivalState: 'Disabled',
    historyArchivalUri: '',
    visibilityArchivalState: 'Disabled',
    visibilityArchivalUri: '',
    customSearchAttributeAliases: {},
  },
  replicationConfig: {
    activeClusterName: 'active',
    clusters: [
      {
        clusterName: 'active',
      },
    ],
    state: 'Unspecified',
  },
  failoverVersion: '0',
  isGlobalNamespace: false,
  failoverHistory: [],
};

const MOCK_NAMESPACE_WITH_PAUSE_CAPABILITY = {
  ...MOCK_DEFAULT_NAMESPACE,
  namespaceInfo: {
    ...MOCK_DEFAULT_NAMESPACE.namespaceInfo,
    capabilities: {
      ...MOCK_DEFAULT_NAMESPACE.namespaceInfo.capabilities,
      workflowPause: true,
    },
  },
};

export const mockNamespaceApi = (page: Page, archived = false) => {
  return page.route(NAMESPACE_API, (route) => {
    route.fulfill({
      json: archived ? MOCK_ARCHIVED_NAMESPACE : MOCK_DEFAULT_NAMESPACE,
    });
  });
};

export const mockNamespaceWithStandaloneActivityHandoff = (page: Page) => {
  const namespaceInfo = MOCK_DEFAULT_NAMESPACE.namespaceInfo;
  return page.route(NAMESPACE_API, (route) =>
    route.fulfill({
      json: {
        ...MOCK_DEFAULT_NAMESPACE,
        namespaceInfo: {
          ...namespaceInfo,
          capabilities: {
            ...namespaceInfo.capabilities,
            standaloneActivityHandoff: true,
          },
        },
      },
    }),
  );
};

export const mockNamespaceWithPauseCapability = (page: Page) => {
  return page.route(NAMESPACE_API, (route) => {
    route.fulfill({
      json: MOCK_NAMESPACE_WITH_PAUSE_CAPABILITY,
    });
  });
};

const MOCK_NAMESPACE_WITH_NEXUS_OPERATIONS = {
  ...MOCK_DEFAULT_NAMESPACE,
  namespaceInfo: {
    ...MOCK_DEFAULT_NAMESPACE.namespaceInfo,
    capabilities: {
      ...MOCK_DEFAULT_NAMESPACE.namespaceInfo.capabilities,
      standaloneNexusOperation: true,
    },
  },
};

export const mockNamespaceWithNexusOperations = (page: Page) => {
  return page.route(NAMESPACE_API, (route) => {
    route.fulfill({
      json: MOCK_NAMESPACE_WITH_NEXUS_OPERATIONS,
    });
  });
};

const MOCK_NAMESPACE_WITH_NO_WORKER_HEARTBEATS = {
  ...MOCK_DEFAULT_NAMESPACE,
  namespaceInfo: {
    ...MOCK_DEFAULT_NAMESPACE.namespaceInfo,
    capabilities: {
      ...MOCK_DEFAULT_NAMESPACE.namespaceInfo.capabilities,
      workerHeartbeats: false,
    },
  },
};

export const mockNamespaceWithNoWorkerHeartbeats = (page: Page) => {
  return page.route(NAMESPACE_API, (route) => {
    route.fulfill({
      json: MOCK_NAMESPACE_WITH_NO_WORKER_HEARTBEATS,
    });
  });
};

const MOCK_NAMESPACE_WITHOUT_STANDALONE_ACTIVITY_START_DELAY = {
  ...MOCK_DEFAULT_NAMESPACE,
  namespaceInfo: {
    ...MOCK_DEFAULT_NAMESPACE.namespaceInfo,
    capabilities: {
      ...MOCK_DEFAULT_NAMESPACE.namespaceInfo.capabilities,
      standaloneActivityStartDelay: false,
    },
  },
};

export const mockNamespaceWithoutStandaloneActivityStartDelay = (
  page: Page,
) => {
  return page.route(NAMESPACE_API, (route) => {
    route.fulfill({
      json: MOCK_NAMESPACE_WITHOUT_STANDALONE_ACTIVITY_START_DELAY,
    });
  });
};
