import { readable } from 'svelte/store';

import type { Settings } from '$lib/types/global';

interface Page<Params extends Record<string, string> = Record<string, string>> {
  url: URL;
  params: Params;
  routeId: string | null;
  data: App.PageData;
  status: number;
  error: Error | null;
}

const settings: Settings = {
  banner: { text: '', color: 'info' },
  auth: {
    enabled: false,
    options: null,
    redirectToProvider: false,
  },
  baseUrl: 'http://localhost:3000',
  codec: {
    endpoint: '',
    passAccessToken: false,
    includeCredentials: false,
  },
  defaultNamespace: 'default',
  disableWriteActions: false,
  showTemporalSystemNamespace: false,
  navCollapsedByDefault: false,
  defaultWorkflowColumns: [],
  batchActionsDisabled: false,
  workflowResetDisabled: false,
  workflowPauseDisabled: false,
  workflowCancelDisabled: false,
  workflowSignalDisabled: false,
  workflowUpdateDisabled: false,
  workflowTerminateDisabled: false,
  hideWorkflowQueryErrors: false,
  startWorkflowDisabled: false,
  refreshWorkflowCountsDisabled: false,
  activityCommandsDisabled: false,
  customUi: {
    enabled: false,
    iframeExtensions: [],
  },
  feedbackURL: '',
  disableNewsFetch: false,
  notifyOnNewVersion: false,
  runtimeEnvironment: {
    isCloud: false,
    isLocal: true,
    envOverride: true,
  },
  version: '2.28.0',
};

const data: App.PageData = {
  settings,
};

export const page = readable<Page>({
  error: null,
  params: {
    namespace: 'default',
  },
  routeId: 'namespaces/[namespace]/workflows@root',
  status: 200,
  data,
  url: new URL(
    'http://localhost:3000/namespaces/default/workflows?search=basic&query=WorkflowType%3D%22testing%22',
  ),
});

export const navigating = readable(null);
