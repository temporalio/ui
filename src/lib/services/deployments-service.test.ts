import { afterEach, describe, expect, test, vi } from 'vitest';

import { basePath } from '$lib/utilities/resolve-path';

import {
  buildAgentCoreComputeConfig,
  buildGcpCloudRunComputeConfig,
  buildLambdaComputeConfig,
  buildModalComputeConfig,
  createWorkerDeployment,
  createWorkerDeploymentVersion,
  decodeAgentCoreProviderDetails,
  decodeGcpCloudRunProviderDetails,
  decodeLambdaProviderDetails,
  decodeModalProviderDetails,
  decodeScalerDetails,
  deleteWorkerDeployment,
  deleteWorkerDeploymentVersion,
  fetchDeployment,
  fetchDeploymentVersion,
  fetchPaginatedDeployments,
  setCurrentDeploymentVersion,
  updateWorkerDeploymentVersionComputeConfig,
  validateCurrentWorkerDeploymentVersionComputeConfig,
  validateWorkerDeploymentVersionComputeConfig,
} from './deployments-service';
import { getApiOrigin } from '../utilities/get-api-origin';
import { requestFromAPI } from '../utilities/request-from-api';

vi.mock('../utilities/request-from-api', () => ({
  requestFromAPI: vi.fn().mockImplementation(
    () =>
      new Promise((resolve) =>
        resolve({
          workerDeployments: [],
          nextPageToken: '',
        }),
      ),
  ),
}));

const origin = getApiOrigin();
const namespace = 'test-namespace';
const deploymentName = 'test-deployment';
const buildId = 'v1';
const encodedNamespace = encodeURIComponent(namespace);
const encodedDeploymentName = encodeURIComponent(deploymentName);
const encodedBuildId = encodeURIComponent(buildId);

describe('deployments service', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('fetchPaginatedDeployments', () => {
    test('calls requestFromAPI with correct route and params', async () => {
      const fn = await fetchPaginatedDeployments(namespace, '', vi.fn());
      await fn(50, 'token123');

      expect(requestFromAPI).toHaveBeenCalledOnce();
      expect(requestFromAPI).toHaveBeenCalledWith(
        `${origin}${basePath()}/api/v1/namespaces/${encodedNamespace}/worker-deployments`,
        expect.objectContaining({
          params: {
            pageSize: '50',
            nextPageToken: 'token123',
          },
          onError: expect.any(Function),
          request: expect.any(Function),
        }),
      );
    });

    test('includes query param when query is non-empty', async () => {
      const fn = await fetchPaginatedDeployments(
        namespace,
        'some-query',
        vi.fn(),
      );
      await fn(100, '');

      expect(requestFromAPI).toHaveBeenCalledWith(
        `${origin}${basePath()}/api/v1/namespaces/${encodedNamespace}/worker-deployments`,
        expect.objectContaining({
          params: {
            pageSize: '100',
            nextPageToken: '',
            query: 'some-query',
          },
        }),
      );
    });
  });

  describe('createWorkerDeployment', () => {
    test('calls requestFromAPI with POST and deploymentName in body', async () => {
      vi.mocked(requestFromAPI).mockResolvedValueOnce({} as never);

      await createWorkerDeployment({ namespace, deploymentName });

      expect(requestFromAPI).toHaveBeenCalledOnce();
      expect(requestFromAPI).toHaveBeenCalledWith(
        `${origin}${basePath()}/api/v1/namespaces/${encodedNamespace}/worker-deployments/${encodedDeploymentName}`,
        expect.objectContaining({
          options: expect.objectContaining({
            method: 'POST',
            body: JSON.stringify({ deploymentName }),
          }),
          notifyOnError: false,
        }),
      );
    });
  });

  describe('fetchDeployment', () => {
    test('calls requestFromAPI with correct route', async () => {
      vi.mocked(requestFromAPI).mockResolvedValueOnce({} as never);

      await fetchDeployment({ namespace, deploymentName });

      expect(requestFromAPI).toHaveBeenCalledOnce();
      expect(requestFromAPI).toHaveBeenCalledWith(
        `${origin}${basePath()}/api/v1/namespaces/${encodedNamespace}/worker-deployments/${encodedDeploymentName}`,
        expect.objectContaining({
          request: expect.any(Function),
        }),
      );
    });
  });

  describe('fetchDeploymentVersion', () => {
    test('calls requestFromAPI with correct route', async () => {
      vi.mocked(requestFromAPI).mockResolvedValueOnce({} as never);

      await fetchDeploymentVersion({ namespace, deploymentName, buildId });

      expect(requestFromAPI).toHaveBeenCalledOnce();
      expect(requestFromAPI).toHaveBeenCalledWith(
        `${origin}${basePath()}/api/v1/namespaces/${encodedNamespace}/worker-deployment-versions/${encodedDeploymentName}/${encodedBuildId}`,
        expect.objectContaining({
          request: expect.any(Function),
        }),
      );
    });
  });

  describe('deleteWorkerDeployment', () => {
    test('calls requestFromAPI with DELETE method', async () => {
      vi.mocked(requestFromAPI).mockResolvedValueOnce(undefined as never);

      await deleteWorkerDeployment({ namespace, deploymentName });

      expect(requestFromAPI).toHaveBeenCalledOnce();
      expect(requestFromAPI).toHaveBeenCalledWith(
        `${origin}${basePath()}/api/v1/namespaces/${encodedNamespace}/worker-deployments/${encodedDeploymentName}`,
        expect.objectContaining({
          options: expect.objectContaining({
            method: 'DELETE',
          }),
          notifyOnError: false,
        }),
      );
    });

    test('includes conflictToken in body when provided', async () => {
      vi.mocked(requestFromAPI).mockResolvedValueOnce(undefined as never);

      await deleteWorkerDeployment({
        namespace,
        deploymentName,
        conflictToken: 'abc123',
      });

      expect(requestFromAPI).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          options: expect.objectContaining({
            method: 'DELETE',
            body: JSON.stringify({ conflictToken: 'abc123' }),
          }),
        }),
      );
    });
  });

  describe('deleteWorkerDeploymentVersion', () => {
    test('calls requestFromAPI with DELETE method', async () => {
      vi.mocked(requestFromAPI).mockResolvedValueOnce(undefined as never);

      await deleteWorkerDeploymentVersion({
        namespace,
        deploymentName,
        buildId,
      });

      expect(requestFromAPI).toHaveBeenCalledOnce();
      expect(requestFromAPI).toHaveBeenCalledWith(
        `${origin}${basePath()}/api/v1/namespaces/${encodedNamespace}/worker-deployment-versions/${encodedDeploymentName}/${encodedBuildId}`,
        expect.objectContaining({
          options: expect.objectContaining({
            method: 'DELETE',
          }),
          notifyOnError: false,
        }),
      );
    });

    test('includes conflictToken in body when provided', async () => {
      vi.mocked(requestFromAPI).mockResolvedValueOnce(undefined as never);

      await deleteWorkerDeploymentVersion({
        namespace,
        deploymentName,
        buildId,
        conflictToken: 'tok-xyz',
      });

      expect(requestFromAPI).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          options: expect.objectContaining({
            method: 'DELETE',
            body: JSON.stringify({ conflictToken: 'tok-xyz' }),
          }),
        }),
      );
    });
  });

  describe('createWorkerDeploymentVersion', () => {
    test('calls requestFromAPI with POST and correct body shape', async () => {
      vi.mocked(requestFromAPI).mockResolvedValueOnce(undefined as never);

      const deploymentVersion = { deploymentName, buildId };
      const computeConfig = { scalingGroups: {} };

      await createWorkerDeploymentVersion({
        namespace,
        deploymentVersion,
        computeConfig,
      });

      expect(requestFromAPI).toHaveBeenCalledOnce();
      expect(requestFromAPI).toHaveBeenCalledWith(
        `${origin}${basePath()}/api/v1/namespaces/${encodedNamespace}/worker-deployment-versions/${encodedDeploymentName}`,
        expect.objectContaining({
          options: expect.objectContaining({
            method: 'POST',
            body: JSON.stringify({ deploymentVersion, computeConfig }),
          }),
          notifyOnError: false,
        }),
      );
    });

    test('includes optional identity and requestId in body when provided', async () => {
      vi.mocked(requestFromAPI).mockResolvedValueOnce(undefined as never);

      const deploymentVersion = { deploymentName, buildId };
      const computeConfig = { scalingGroups: {} };

      await createWorkerDeploymentVersion({
        namespace,
        deploymentVersion,
        computeConfig,
        identity: 'user@host',
        requestId: 'req-1',
      });

      expect(requestFromAPI).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          options: expect.objectContaining({
            body: JSON.stringify({
              deploymentVersion,
              computeConfig,
              identity: 'user@host',
              requestId: 'req-1',
            }),
          }),
        }),
      );
    });
  });

  describe('updateWorkerDeploymentVersionComputeConfig', () => {
    test('calls requestFromAPI with POST and computeConfigScalingGroups body', async () => {
      vi.mocked(requestFromAPI).mockResolvedValueOnce(undefined as never);

      const scalingGroup = {
        provider: {
          type: 'aws-lambda',
          details: { data: 'abc', metadata: { encoding: 'xyz' } },
        },
        scaler: {
          type: 'no-sync',
          details: { data: 'def', metadata: { encoding: 'xyz' } },
        },
      };
      const computeConfig = { scalingGroups: { default: scalingGroup } };

      await updateWorkerDeploymentVersionComputeConfig({
        namespace,
        deploymentName,
        buildId,
        computeConfig,
      });

      expect(requestFromAPI).toHaveBeenCalledOnce();
      expect(requestFromAPI).toHaveBeenCalledWith(
        `${origin}${basePath()}/api/v1/namespaces/${encodedNamespace}/worker-deployment-versions/${encodedDeploymentName}/${encodedBuildId}/update-compute-config`,
        expect.objectContaining({
          options: expect.objectContaining({
            method: 'POST',
            body: JSON.stringify({
              computeConfigScalingGroups: {
                default: { scalingGroup, updateMask: 'provider,scaler' },
              },
            }),
          }),
          notifyOnError: false,
        }),
      );
    });

    test('includes an update mask so edits to an existing version persist', async () => {
      vi.mocked(requestFromAPI).mockResolvedValueOnce(undefined as never);

      const computeConfig = {
        scalingGroups: { default: {} },
      };

      await updateWorkerDeploymentVersionComputeConfig({
        namespace,
        deploymentName,
        buildId,
        computeConfig,
      });

      const body = JSON.parse(
        vi.mocked(requestFromAPI).mock.calls[0][1].options.body as string,
      );
      expect(body.computeConfigScalingGroups.default.updateMask).toBe(
        'provider,scaler',
      );
    });

    test('masks region_ids for a group scoped to regions', async () => {
      // An existing group changes only in its masked fields, so its regions
      // would never change otherwise.
      vi.mocked(requestFromAPI).mockResolvedValueOnce(undefined as never);

      await updateWorkerDeploymentVersionComputeConfig({
        namespace,
        deploymentName,
        buildId,
        computeConfig: {
          scalingGroups: { 'aws-us-east-1': { regionIds: ['aws-us-east-1'] } },
        },
      });

      const body = JSON.parse(
        vi.mocked(requestFromAPI).mock.calls[0][1].options.body as string,
      );
      expect(body.computeConfigScalingGroups['aws-us-east-1'].updateMask).toBe(
        'provider,scaler,regionIds',
      );
    });
  });

  describe('removing scaling groups', () => {
    test('sends the groups to remove beside the ones to update', async () => {
      vi.mocked(requestFromAPI).mockResolvedValueOnce(undefined as never);

      await updateWorkerDeploymentVersionComputeConfig({
        namespace,
        deploymentName,
        buildId,
        computeConfig: { scalingGroups: { default: {} } },
        removeScalingGroups: ['secondary'],
      });

      const body = JSON.parse(
        vi.mocked(requestFromAPI).mock.calls[0][1].options.body as string,
      );
      expect(body.removeComputeConfigScalingGroups).toEqual(['secondary']);
      expect(Object.keys(body.computeConfigScalingGroups)).toEqual(['default']);
    });

    test('sends no removal field when nothing is removed', async () => {
      vi.mocked(requestFromAPI).mockResolvedValueOnce(undefined as never);

      await updateWorkerDeploymentVersionComputeConfig({
        namespace,
        deploymentName,
        buildId,
        computeConfig: { scalingGroups: { default: {} } },
      });

      const body = JSON.parse(
        vi.mocked(requestFromAPI).mock.calls[0][1].options.body as string,
      );
      expect(body).not.toHaveProperty('removeComputeConfigScalingGroups');
    });
  });

  describe('validateWorkerDeploymentVersionComputeConfig', () => {
    test('calls requestFromAPI with POST and computeConfigScalingGroups body', async () => {
      vi.mocked(requestFromAPI).mockResolvedValueOnce({ valid: true } as never);

      const scalingGroup = {
        provider: {
          type: 'aws-lambda',
          details: { data: 'abc', metadata: { encoding: 'xyz' } },
        },
        scaler: {
          type: 'no-sync',
          details: { data: 'def', metadata: { encoding: 'xyz' } },
        },
      };
      const computeConfig = { scalingGroups: { default: scalingGroup } };

      await validateWorkerDeploymentVersionComputeConfig({
        namespace,
        deploymentName,
        buildId,
        computeConfig,
      });

      expect(requestFromAPI).toHaveBeenCalledOnce();
      expect(requestFromAPI).toHaveBeenCalledWith(
        `${origin}${basePath()}/api/v1/namespaces/${encodedNamespace}/worker-deployment-versions/${encodedDeploymentName}/${encodedBuildId}/validate-compute-config`,
        expect.objectContaining({
          options: expect.objectContaining({
            method: 'POST',
            body: JSON.stringify({
              computeConfigScalingGroups: {
                default: { scalingGroup, updateMask: 'provider,scaler' },
              },
            }),
          }),
          notifyOnError: false,
        }),
      );
    });
  });

  describe('validateCurrentWorkerDeploymentVersionComputeConfig', () => {
    test('calls requestFromAPI with an empty POST body to validate the persisted config', async () => {
      vi.mocked(requestFromAPI).mockResolvedValueOnce({} as never);

      await validateCurrentWorkerDeploymentVersionComputeConfig({
        namespace,
        deploymentName,
        buildId,
      });

      expect(requestFromAPI).toHaveBeenCalledOnce();
      expect(requestFromAPI).toHaveBeenCalledWith(
        `${origin}${basePath()}/api/v1/namespaces/${encodedNamespace}/worker-deployment-versions/${encodedDeploymentName}/${encodedBuildId}/validate-compute-config`,
        expect.objectContaining({
          options: expect.objectContaining({
            method: 'POST',
            body: JSON.stringify({}),
          }),
          notifyOnError: false,
        }),
      );
    });
  });

  describe('setCurrentDeploymentVersion', () => {
    test('calls requestFromAPI with POST and version as deploymentName.buildId', async () => {
      vi.mocked(requestFromAPI).mockResolvedValueOnce(undefined as never);

      await setCurrentDeploymentVersion({ namespace, deploymentName, buildId });

      expect(requestFromAPI).toHaveBeenCalledOnce();
      expect(requestFromAPI).toHaveBeenCalledWith(
        `${origin}${basePath()}/api/v1/namespaces/${encodedNamespace}/worker-deployments/${encodedDeploymentName}/set-current-version`,
        expect.objectContaining({
          options: expect.objectContaining({
            method: 'POST',
            body: JSON.stringify({ version: `${deploymentName}.${buildId}` }),
          }),
        }),
      );
    });
  });

  describe('buildLambdaComputeConfig', () => {
    test('returns correct ComputeConfig shape with base64-encoded provider details', () => {
      const lambdaArn =
        'arn:aws:lambda:us-east-1:123456789012:function:my-func';
      const iamRoleArn = 'arn:aws:iam::123456789012:role/my-role';

      const result = buildLambdaComputeConfig(lambdaArn, iamRoleArn);

      const scalingGroup = result.scalingGroups?.['default'];
      expect(scalingGroup).toBeDefined();
      expect(scalingGroup?.provider?.type).toBe('aws-lambda');

      const providerData = scalingGroup?.provider?.details?.data;
      expect(providerData).toBeDefined();
      const decoded = JSON.parse(atob(providerData!));
      expect(decoded.arn).toBe(lambdaArn);
      expect(decoded.role).toBe(iamRoleArn);
      expect(decoded.role_external_id).toBeUndefined();
    });

    test('includes roleExternalId in provider data when provided', () => {
      const result = buildLambdaComputeConfig('arn:lambda', 'arn:role', {
        roleExternalId: 'ext-id-123',
      });

      const providerData =
        result.scalingGroups?.['default']?.provider?.details?.data;
      const decoded = JSON.parse(atob(providerData!));
      expect(decoded.role_external_id).toBe('ext-id-123');
    });

    test('includes scaling options in scaler details', () => {
      const result = buildLambdaComputeConfig('arn:lambda', 'arn:role', {
        scaleUpCooloffMs: 1000,
        maxWorkerLifetimeMs: 60000,
      });

      const scalerData =
        result.scalingGroups?.['default']?.scaler?.details?.data;
      const decoded = JSON.parse(atob(scalerData!));
      expect(decoded.scale_up_cooloff_ms).toBe(1000);
      expect(decoded.max_worker_lifetime_ms).toBe(60000);
    });
  });

  describe('buildAgentCoreComputeConfig', () => {
    const endpointArn =
      'arn:aws:bedrock-agentcore:us-west-2:123456789012:runtime/orders-abc123/runtime-endpoint/DEFAULT';
    const iamRoleArn = 'arn:aws:iam::123456789012:role/my-role';

    test('writes the endpoint ARN under endpoint_arn, not arn', () => {
      const result = buildAgentCoreComputeConfig(endpointArn, iamRoleArn);

      const scalingGroup = result.scalingGroups?.['default'];
      expect(scalingGroup?.provider?.type).toBe('aws-agentcore');

      const decoded = JSON.parse(
        atob(scalingGroup?.provider?.details?.data as string),
      );
      expect(decoded.endpoint_arn).toBe(endpointArn);
      expect(decoded.arn).toBeUndefined();
      expect(decoded.role).toBe(iamRoleArn);
    });

    test('pairs with the no-sync scaler, like Lambda', () => {
      const result = buildAgentCoreComputeConfig(endpointArn, iamRoleArn, {
        scaleUpCooloffMs: 1000,
        maxWorkerLifetimeMs: 60000,
      });

      const scalingGroup = result.scalingGroups?.['default'];
      expect(scalingGroup?.scaler?.type).toBe('no-sync');

      const decoded = JSON.parse(
        atob(scalingGroup?.scaler?.details?.data as string),
      );
      expect(decoded.scale_up_cooloff_ms).toBe(1000);
      expect(decoded.max_worker_lifetime_ms).toBe(60000);
    });

    test('round-trips through decodeAgentCoreProviderDetails', () => {
      const config = buildAgentCoreComputeConfig(endpointArn, iamRoleArn, {
        roleExternalId: 'tmprl-ext-id',
      });

      expect(decodeAgentCoreProviderDetails(config)).toEqual({
        agentCoreEndpointArn: endpointArn,
        iamRoleArn,
        roleExternalId: 'tmprl-ext-id',
      });
    });

    test('decoders do not cross provider types', () => {
      const agentCore = buildAgentCoreComputeConfig(endpointArn, iamRoleArn);
      const lambda = buildLambdaComputeConfig('arn:lambda', iamRoleArn);

      expect(decodeLambdaProviderDetails(agentCore)).toEqual({});
      expect(decodeAgentCoreProviderDetails(lambda)).toEqual({});
    });
  });

  describe('buildGcpCloudRunComputeConfig', () => {
    test('builds rate-based scaler details with replica defaults', () => {
      const result = buildGcpCloudRunComputeConfig(
        'test-project',
        'us-central1',
        'test-pool',
        'worker@test-project.iam.gserviceaccount.com',
      );
      const scalingGroup = result.scalingGroups?.['default'];

      expect(scalingGroup?.provider?.type).toBe('gcp-cloud-run');
      expect(scalingGroup?.scaler?.type).toBe('rate-based');
      expect(
        JSON.parse(atob(scalingGroup?.scaler?.details?.data ?? '')),
      ).toEqual({
        min_count: 0,
        max_count: 30,
        initial_count: 0,
        utilization_target: 0.8,
        no_sync_quiet_ms: 90_000,
      });
    });

    test('round-trips Modal provider details', () => {
      const config = buildModalComputeConfig(
        'temporal-sprint-demo',
        'temporal_worker',
        'compute-testing',
        '',
        '3',
      );

      expect(decodeModalProviderDetails(config)).toEqual({
        modalAppName: 'temporal-sprint-demo',
        modalFunctionName: 'temporal_worker',
        modalEnvironment: 'compute-testing',
        modalAppVersion: '3',
      });
    });

    test('round-trips custom provider and replica details', () => {
      const config = buildGcpCloudRunComputeConfig(
        'test-project',
        'us-east1',
        'worker-pool',
        'worker@example.com',
        {
          minReplicas: 4,
          maxReplicas: 12,
          initialReplicas: 6,
          utilizationTarget: 0.65,
          scaleDownStabilizationMs: 300_000,
        },
      );

      expect(decodeGcpCloudRunProviderDetails(config)).toEqual({
        gcpProject: 'test-project',
        gcpRegion: 'us-east1',
        gcpWorkerPool: 'worker-pool',
        gcpServiceAccount: 'worker@example.com',
      });
      expect(decodeScalerDetails(config)).toMatchObject({
        minReplicas: 4,
        maxReplicas: 12,
        initialReplicas: 6,
        utilizationTarget: 0.65,
        scaleDownStabilizationMs: 300_000,
      });
      expect(
        JSON.parse(
          atob(config.scalingGroups?.['default']?.scaler?.details?.data ?? ''),
        ),
      ).toMatchObject({
        initial_count: 6,
        utilization_target: 0.65,
        no_sync_quiet_ms: 300_000,
      });
    });

    test('sends a zero stabilization window rather than the default', () => {
      const config = buildGcpCloudRunComputeConfig(
        'test-project',
        'us-east1',
        'worker-pool',
        'worker@example.com',
        { scaleDownStabilizationMs: 0 },
      );

      expect(
        JSON.parse(
          atob(config.scalingGroups?.['default']?.scaler?.details?.data ?? ''),
        ),
      ).toMatchObject({ no_sync_quiet_ms: 0 });
      expect(decodeScalerDetails(config)).toMatchObject({
        scaleDownStabilizationMs: 0,
      });
    });
  });

  describe('decodeLambdaProviderDetails', () => {
    test('returns empty object when no computeConfig provided', () => {
      expect(decodeLambdaProviderDetails(undefined)).toEqual({});
    });

    test('round-trips with buildLambdaComputeConfig output', () => {
      const lambdaArn = 'arn:aws:lambda:us-east-1:123:function:fn';
      const iamRoleArn = 'arn:aws:iam::123:role/r';
      const config = buildLambdaComputeConfig(lambdaArn, iamRoleArn, {
        roleExternalId: 'external-123',
      });

      const result = decodeLambdaProviderDetails(config);
      expect(result.lambdaArn).toBe(lambdaArn);
      expect(result.iamRoleArn).toBe(iamRoleArn);
      expect(result.roleExternalId).toBe('external-123');
    });

    test('returns empty object when provider data is missing', () => {
      const config = { scalingGroups: { default: {} } };
      expect(decodeLambdaProviderDetails(config)).toEqual({});
    });
  });

  describe('decodeScalerDetails', () => {
    test('returns empty object when no computeConfig provided', () => {
      expect(decodeScalerDetails(undefined)).toEqual({});
    });

    test('round-trips with buildLambdaComputeConfig scaling options', () => {
      const config = buildLambdaComputeConfig('arn:lambda', 'arn:role', {
        scaleUpCooloffMs: 500,
        scaleUpBacklogThreshold: 10,
        maxWorkerLifetimeMs: 30000,
        scaleUpDispatchRateEpsilon: 0.01,
        metricsPollIntervalMs: 2000,
      });

      const result = decodeScalerDetails(config);
      expect(result.scaleUpCooloffMs).toBe(500);
      expect(result.scaleUpBacklogThreshold).toBe(10);
      expect(result.maxWorkerLifetimeMs).toBe(30000);
      expect(result.scaleUpDispatchRateEpsilon).toBe(0.01);
      expect(result.metricsPollIntervalMs).toBe(2000);
    });

    test('returns empty object when scaler data is missing', () => {
      const config = { scalingGroups: { default: {} } };
      expect(decodeScalerDetails(config)).toEqual({});
    });

    test('returns only defined fields', () => {
      const config = buildLambdaComputeConfig('arn:lambda', 'arn:role', {
        scaleUpCooloffMs: 100,
      });

      const result = decodeScalerDetails(config);
      expect(result.scaleUpCooloffMs).toBe(100);
      expect(result.scaleUpBacklogThreshold).toBeUndefined();
      expect(result.maxWorkerLifetimeMs).toBeUndefined();
    });
  });
});
