import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { CustomUIResponse, SettingsResponse } from '$lib/types';
import { requestFromAPI } from '$lib/utilities/request-from-api';

import {
  fetchSettings,
  fetchUiExtensions,
  isCloudMatch,
  isLocalRuntimeEnvironment,
} from './settings-service';

vi.mock('$lib/utilities/get-api-origin', () => ({
  getApiOrigin: () => 'http://localhost:8080',
}));

vi.mock('$lib/utilities/request-from-api', () => ({
  requestFromAPI: vi.fn(),
}));

vi.mock('$lib/utilities/route-for-api', () => ({
  routeForApi: (route: string) => `/api/v1/${route}`,
}));

const settingsResponse = (
  overrides: Partial<SettingsResponse> = {},
): SettingsResponse => ({
  Auth: { Enabled: false, Options: [] },
  Codec: {
    Endpoint: '',
    PassAccessToken: false,
    IncludeCredentials: false,
  },
  DefaultNamespace: 'default',
  DisableWriteActions: false,
  WorkflowTerminateDisabled: false,
  WorkflowCancelDisabled: false,
  WorkflowSignalDisabled: false,
  WorkflowUpdateDisabled: false,
  WorkflowResetDisabled: false,
  WorkflowPauseDisabled: false,
  BatchActionsDisabled: false,
  StartWorkflowDisabled: false,
  HideWorkflowQueryErrors: false,
  RefreshWorkflowCountsDisabled: false,
  ActivityCommandsDisabled: false,
  CustomUI: {
    Enabled: false,
  },
  ShowTemporalSystemNamespace: false,
  NavCollapsedByDefault: false,
  FeedbackURL: '',
  DisableNewsFetch: false,
  Version: '2.51.0',
  ...overrides,
});

beforeEach(() => {
  vi.mocked(requestFromAPI).mockReset();
});

describe('isCloudMatch', () => {
  it('should return true for tmprl.cloud', () => {
    expect(isCloudMatch.test('tmprl.cloud')).toBe(true);
  });

  it('should return true for tmprl-test.cloud', () => {
    expect(isCloudMatch.test('tmprl.cloud')).toBe(true);
  });

  it('should return false for non Temporal domains', () => {
    expect(isCloudMatch.test(undefined as unknown as string)).toBe(false);
    expect(isCloudMatch.test('xxx.xxx')).toBe(false);
    expect(isCloudMatch.test('localhost:3000')).toBe(false);
  });
});

describe('isLocalRuntimeEnvironment', () => {
  it('uses an explicit environment override instead of the hostname', () => {
    expect(
      isLocalRuntimeEnvironment({
        environmentOverride: 'local',
        hostname: 'account.tmprl.cloud',
      }),
    ).toBe(true);
    expect(
      isLocalRuntimeEnvironment({
        environmentOverride: 'cloud',
        hostname: 'localhost',
      }),
    ).toBe(false);
  });

  it('treats an unoverridden local UI host as local', () => {
    expect(
      isLocalRuntimeEnvironment({
        environmentOverride: null,
        hostname: 'localhost',
      }),
    ).toBe(true);
  });

  it('treats an unoverridden Temporal Cloud hostname as non-local', () => {
    expect(
      isLocalRuntimeEnvironment({
        environmentOverride: null,
        hostname: 'account.tmprl.cloud',
      }),
    ).toBe(false);
  });
});

describe('fetchSettings', () => {
  it('defaults to an empty info banner when omitted', async () => {
    vi.mocked(requestFromAPI).mockResolvedValue(settingsResponse());

    expect((await fetchSettings()).banner).toEqual({ text: '', color: 'info' });
  });

  it.each([
    [undefined, ''],
    ['', ''],
    ['   ', ''],
    [' PRODUCTION us-east-1 ', 'PRODUCTION us-east-1'],
  ])('normalizes banner text %j to %j', async (Text, expected) => {
    vi.mocked(requestFromAPI).mockResolvedValue(
      settingsResponse({ Banner: { Text, Color: 'info' } }),
    );

    expect((await fetchSettings()).banner.text).toBe(expected);
  });

  it.each([
    [' Neutral ', 'neutral'],
    ['info', 'info'],
    ['INFO', 'info'],
    ['Warning', 'warning'],
    [' success ', 'success'],
    ['DANGER', 'danger'],
    ['ERROR', 'error'],
    ['Accent', 'accent'],
  ])('normalizes banner color %j to %j', async (Color, expected) => {
    vi.mocked(requestFromAPI).mockResolvedValue(
      settingsResponse({ Banner: { Text: 'Test', Color } }),
    );

    expect((await fetchSettings()).banner).toEqual({
      text: 'Test',
      color: expected,
    });
  });

  it.each([
    null,
    'invalid',
    42,
    true,
    [],
    {},
    { Text: 'Test' },
    { Color: 'warning' },
    { Text: null, Color: 'info' },
    { Text: 42, Color: 'info' },
    { Text: true, Color: 'info' },
    { Text: ['Test'], Color: 'info' },
    { Text: { label: 'Test' }, Color: 'info' },
    { Text: 'Test', Color: null },
    { Text: 'Test', Color: 42 },
    { Text: 'Test', Color: ['info'] },
    { Text: 'Test', Color: { name: 'info' } },
    { Text: 'Test', Color: '' },
    { Text: 'Test', Color: '   ' },
    { Text: 'Test', Color: 'purple' },
    { Text: 'Test', Color: '#ff0000' },
    { Text: 'Test', Color: 'toString' },
    { Text: '"Test"', Color: 'info' },
    { Text: "'Test'", Color: 'info' },
    { Text: 'Test & staging', Color: 'info' },
    { Text: 'Test: staging', Color: 'info' },
    { Text: 'Test\nregion', Color: 'info' },
    { Text: 'Test\u0001region', Color: 'info' },
  ])('hides invalid banner settings %j without throwing', async (Banner) => {
    vi.mocked(requestFromAPI).mockResolvedValue({
      ...settingsResponse(),
      Banner,
    });

    expect((await fetchSettings()).banner).toEqual({ text: '', color: 'info' });
  });

  it('maps navCollapsedByDefault from settings response', async () => {
    vi.mocked(requestFromAPI).mockResolvedValue(
      settingsResponse({ NavCollapsedByDefault: true }),
    );

    const settings = await fetchSettings();

    expect(settings.navCollapsedByDefault).toBe(true);
  });

  it('defaults navCollapsedByDefault to false when omitted', async () => {
    const response = settingsResponse();
    delete (response as Partial<SettingsResponse>).NavCollapsedByDefault;
    vi.mocked(requestFromAPI).mockResolvedValue(response);

    const settings = await fetchSettings();

    expect(settings.navCollapsedByDefault).toBe(false);
  });

  it('maps defaultWorkflowColumns from settings response in order', async () => {
    vi.mocked(requestFromAPI).mockResolvedValue(
      settingsResponse({
        DefaultWorkflowColumns: ['Type', 'Status', 'CustomerId'],
      }),
    );

    const settings = await fetchSettings();

    expect(settings.defaultWorkflowColumns).toEqual([
      'Type',
      'Status',
      'CustomerId',
    ]);
  });

  it.each([undefined, null, 'Status', 42, {}])(
    'defaults defaultWorkflowColumns to an empty list for %j',
    async (DefaultWorkflowColumns) => {
      vi.mocked(requestFromAPI).mockResolvedValue({
        ...settingsResponse(),
        DefaultWorkflowColumns,
      });

      const settings = await fetchSettings();

      expect(settings.defaultWorkflowColumns).toEqual([]);
    },
  );

  it('trims defaultWorkflowColumns and drops blank, duplicate, and non-string labels', async () => {
    vi.mocked(requestFromAPI).mockResolvedValue({
      ...settingsResponse(),
      DefaultWorkflowColumns: [' Status ', ' ', 42, null, 'Type', 'Status'],
    });

    const settings = await fetchSettings();

    expect(settings.defaultWorkflowColumns).toEqual(['Status', 'Type']);
  });

  it('maps disableNewsFetch from settings response', async () => {
    vi.mocked(requestFromAPI).mockResolvedValue(
      settingsResponse({ DisableNewsFetch: true }),
    );

    const settings = await fetchSettings();

    expect(settings.disableNewsFetch).toBe(true);
  });

  it('should map redirectToProvider auth settings', async () => {
    vi.mocked(requestFromAPI).mockResolvedValue(
      settingsResponse({
        Auth: {
          Enabled: true,
          Options: ['audience'],
          RedirectToProvider: true,
        },
      }),
    );

    const settings = await fetchSettings();

    expect(settings.auth).toEqual({
      enabled: true,
      options: ['audience'],
      redirectToProvider: true,
    });
  });

  it('should default redirectToProvider to false', async () => {
    vi.mocked(requestFromAPI).mockResolvedValue(
      settingsResponse({
        Auth: {
          Enabled: true,
          Options: null,
        },
      }),
    );

    const settings = await fetchSettings();

    expect(settings.auth.redirectToProvider).toBe(false);
  });

  it('exposes only the custom UI feature flag from public settings', async () => {
    vi.mocked(requestFromAPI).mockResolvedValue(
      settingsResponse({
        CustomUI: {
          Enabled: true,
        },
      }),
    );

    const settings = await fetchSettings();

    expect(settings.customUi).toEqual({
      enabled: true,
      iframeExtensions: [],
    });
  });
});

describe('fetchUiExtensions', () => {
  it('loads and maps definitions from the private registry endpoint', async () => {
    const registry: CustomUIResponse = {
      Enabled: true,
      IframeExtensions: [
        {
          ID: 'incident-panel',
          Title: 'Incident Panel',
          Slot: 'workflow.header.after-details',
          Src: 'https://extensions.example.com/workflow-header.html',
          AllowedOrigin: 'https://extensions.example.com',
          RoutePatterns: ['/namespaces/:namespace/workflows/:workflow/:run/*'],
          Sandbox: {
            AllowPopups: true,
            AllowSameOrigin: true,
          },
          Sizing: {
            DefaultHeight: 160,
            MinHeight: 0,
            MaxHeight: 480,
            DefaultWidth: 0,
            MinWidth: 0,
            MaxWidth: 0,
          },
          Permissions: ['context:workflow'],
        },
        {
          ID: 'invalid-slot',
          Slot: 'arbitrary.dom.selector',
          Src: 'https://extensions.example.com/invalid.html',
          AllowedOrigin: 'https://extensions.example.com',
        },
      ],
    };
    vi.mocked(requestFromAPI).mockResolvedValue(registry);
    const request = vi.fn<typeof fetch>();

    const extensions = await fetchUiExtensions(request);

    expect(requestFromAPI).toHaveBeenCalledWith('/api/v1/ui-extensions', {
      request,
      notifyOnError: false,
    });
    expect(extensions).toEqual([
      {
        id: 'incident-panel',
        title: 'Incident Panel',
        slot: 'workflow.header.after-details',
        src: 'https://extensions.example.com/workflow-header.html',
        allowedOrigin: 'https://extensions.example.com',
        routePatterns: ['/namespaces/:namespace/workflows/:workflow/:run/*'],
        sandbox: {
          allowDownloads: false,
          allowForms: false,
          allowModals: false,
          allowPopups: true,
          allowSameOrigin: true,
        },
        sizing: {
          defaultHeight: 160,
          minHeight: undefined,
          maxHeight: 480,
          defaultWidth: undefined,
          minWidth: undefined,
          maxWidth: undefined,
        },
        permissions: ['context:workflow'],
      },
    ]);
  });

  it('returns no extensions when the registry is disabled or unavailable', async () => {
    vi.mocked(requestFromAPI).mockResolvedValueOnce({
      Enabled: false,
      IframeExtensions: [],
    });
    await expect(fetchUiExtensions()).resolves.toEqual([]);

    vi.mocked(requestFromAPI).mockRejectedValueOnce(new Error('unavailable'));
    await expect(fetchUiExtensions()).resolves.toEqual([]);
  });

  it('drops definitions containing unknown slots or permissions', async () => {
    vi.mocked(requestFromAPI).mockResolvedValue({
      Enabled: true,
      IframeExtensions: [
        {
          ID: 'unknown-permission',
          Slot: 'app.top-nav.actions.after',
          Src: 'https://extensions.example.com/status.html',
          AllowedOrigin: 'https://extensions.example.com',
          Permissions: ['context:user'],
        },
        {
          ID: 'unknown-slot',
          Slot: 'app.anywhere',
          Src: 'https://extensions.example.com/status.html',
          AllowedOrigin: 'https://extensions.example.com',
        },
      ],
    });

    await expect(fetchUiExtensions()).resolves.toEqual([]);
  });
});
