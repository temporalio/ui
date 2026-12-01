import { describe, expect, it } from 'vitest';

import {
  buildComputeConfigForRegions,
  createDeploymentSchema,
  createVersionSchema,
  editVersionSchema,
  formValuesFromGroup,
  getInitialComputeProvider,
  interpolateTerraformTemplate,
  msToScaleDownStabilization,
  savedComputeProvider,
  savesRegionGroups,
  scaleDownStabilizationToMs,
  validateRegionValues,
} from './shared';

describe('scale-down stabilization conversion', () => {
  it.each([
    ['0s', 0],
    ['0.1s', 100],
    ['90s', 90_000],
    ['300s', 300_000],
  ])('converts %s to %i ms', (duration, ms) => {
    expect(scaleDownStabilizationToMs(duration)).toBe(ms);
  });

  it.each([
    [0, '0s'],
    [100, '0.1s'],
    [90_000, '90s'],
    [300_000, '300s'],
  ])('converts %i ms back to %s', (ms, duration) => {
    expect(msToScaleDownStabilization(ms)).toBe(duration);
  });

  it('round-trips the value the CLI defaults to', () => {
    expect(scaleDownStabilizationToMs(msToScaleDownStabilization(90_000))).toBe(
      90_000,
    );
  });
});

describe('getInitialComputeProvider', () => {
  it('defaults to Lambda when provider configuration is omitted', () => {
    expect(getInitialComputeProvider()).toBe('lambda');
  });

  it('uses the first visible enabled configured provider', () => {
    expect(
      getInitialComputeProvider({
        providers: [
          { value: 'lambda', disabled: true },
          { value: 'cloud-run' },
        ],
      }),
    ).toBe('cloud-run');
  });

  it('ignores hidden providers', () => {
    expect(
      getInitialComputeProvider({
        providers: [{ value: 'lambda', hidden: true }, { value: 'cloud-run' }],
      }),
    ).toBe('cloud-run');
  });

  it('has no provider when no configured provider is selectable', () => {
    expect(
      getInitialComputeProvider({
        providers: [
          { value: 'lambda', disabled: true },
          { value: 'cloud-run', hidden: true },
        ],
      }),
    ).toBeUndefined();
  });

  it('preserves an existing visible provider when it is disabled', () => {
    expect(
      getInitialComputeProvider({
        provider: 'lambda',
        providers: [
          { value: 'lambda', disabled: true },
          { value: 'cloud-run' },
        ],
      }),
    ).toBe('lambda');
  });

  it('preserves an existing provider when provider configuration is omitted', () => {
    expect(getInitialComputeProvider({ provider: 'cloud-run' })).toBe(
      'cloud-run',
    );
  });

  it('uses the first visible enabled provider when the existing provider is hidden', () => {
    expect(
      getInitialComputeProvider({
        provider: 'lambda',
        providers: [{ value: 'lambda', hidden: true }, { value: 'cloud-run' }],
      }),
    ).toBe('cloud-run');
  });

  it('uses the first visible enabled provider when the existing provider is absent', () => {
    expect(
      getInitialComputeProvider({
        provider: 'cloud-run',
        providers: [{ value: 'lambda' }],
      }),
    ).toBe('lambda');
  });
});

describe('Cloud Run replica validation', () => {
  const baseCloudRunData = {
    provider: 'cloud-run' as const,
    lambdaArn: '',
    iamRoleArn: '',
    roleExternalId: '',
    gcpProject: 'test-project',
    gcpRegion: 'us-central1',
    gcpWorkerPool: 'test-pool',
    gcpServiceAccount: 'worker@test-project.iam.gserviceaccount.com',
  };

  it('applies replica defaults', () => {
    const result = editVersionSchema.parse(baseCloudRunData);

    expect(result.minReplicas).toBe(0);
    expect(result.maxReplicas).toBe(30);
    expect(result.initialReplicas).toBe(0);
    expect(result.utilizationTarget).toBe(0.8);
    expect(result.scaleDownStabilization).toBe('90s');
  });

  it.each([
    ['negative minimum', { minReplicas: -1, maxReplicas: 30 }],
    ['zero maximum', { minReplicas: 0, maxReplicas: 0 }],
    ['fractional minimum', { minReplicas: 0.5, maxReplicas: 30 }],
    ['fractional maximum', { minReplicas: 0, maxReplicas: 30.5 }],
    ['maximum above the backend limit', { maxReplicas: 2_147_483_648 }],
    ['minimum above maximum', { minReplicas: 31, maxReplicas: 30 }],
    [
      'initial below minimum',
      { minReplicas: 2, maxReplicas: 30, initialReplicas: 1 },
    ],
    [
      'initial above maximum',
      { minReplicas: 0, maxReplicas: 30, initialReplicas: 31 },
    ],
    ['zero utilization', { utilizationTarget: 0 }],
    ['utilization above one', { utilizationTarget: 1.01 }],
    ['negative stabilization window', { scaleDownStabilization: '-1s' }],
    [
      'sub-millisecond stabilization window',
      { scaleDownStabilization: '0.0005s' },
    ],
    ['unitless stabilization window', { scaleDownStabilization: '90' }],
  ])('rejects %s', (_name, replicas) => {
    expect(
      editVersionSchema.safeParse({ ...baseCloudRunData, ...replicas }).success,
    ).toBe(false);
  });

  it('uses the same replica defaults when creating a deployment', () => {
    const result = createDeploymentSchema.parse({
      ...baseCloudRunData,
      name: 'test-deployment',
      buildId: 'v1',
    });

    expect(result).toMatchObject({
      minReplicas: 0,
      maxReplicas: 30,
      initialReplicas: 0,
      utilizationTarget: 0.8,
      scaleDownStabilization: '90s',
    });
  });

  it('accepts a zero stabilization window', () => {
    const result = editVersionSchema.parse({
      ...baseCloudRunData,
      scaleDownStabilization: '0s',
    });

    expect(result.scaleDownStabilization).toBe('0s');
  });

  it('accepts a whole-millisecond stabilization window', () => {
    const result = editVersionSchema.parse({
      ...baseCloudRunData,
      scaleDownStabilization: '0.1s',
    });

    expect(result.scaleDownStabilization).toBe('0.1s');
  });
});

describe('interpolateTerraformTemplate', () => {
  const template = `module "serverless-worker-lambda" {
  source = "terraform-modules/modules/serverless-workers/aws/lambda"

  external_id = "<external-id>"

  # IAM principals allowed to assume this role to invoke your workers.
  temporal_cloud_principals = [
    "<principal-arn>",
  ]

  lambda_function_arns = [
    "arn:aws:lambda:us-east-1:123456789012:function:my-worker-1",
    "arn:aws:lambda:us-east-1:123456789012:function:my-worker-2",
  ]
}`;

  it('replaces the external id placeholder with the provided value', () => {
    const result = interpolateTerraformTemplate(template, {
      externalId: 'my-external-id',
    });

    expect(result).toContain('external_id = "my-external-id"');
    expect(result).not.toContain('<external-id>');
  });

  it('replaces the example lambda function ARNs with the provided ARN', () => {
    const arn = 'arn:aws:lambda:us-west-2:093235337669:function:hello-activity';
    const result = interpolateTerraformTemplate(template, { lambdaArn: arn });

    expect(result).toContain(`lambda_function_arns = [\n    "${arn}",\n  ]`);
    expect(result).not.toContain('my-worker-1');
  });

  it('renders comma-separated ARNs as separate list entries', () => {
    const first = 'arn:aws:lambda:us-east-1:093235337669:function:worker-a';
    const second = 'arn:aws:lambda:us-east-1:093235337669:function:worker-b';
    const result = interpolateTerraformTemplate(template, {
      lambdaArn: `${first}, ${second}`,
    });

    expect(result).toContain(
      `lambda_function_arns = [\n    "${first}",\n    "${second}",\n  ]`,
    );
    expect(result).not.toContain('my-worker-1');
  });

  it('ignores empty segments from stray commas and whitespace', () => {
    const arn = 'arn:aws:lambda:us-east-1:093235337669:function:worker-a';
    const result = interpolateTerraformTemplate(template, {
      lambdaArn: ` ${arn}, `,
    });

    expect(result).toContain(`lambda_function_arns = [\n    "${arn}",\n  ]`);
  });

  it('replaces both values together', () => {
    const arn = 'arn:aws:lambda:us-east-1:093235337669:function:surveypoll';
    const result = interpolateTerraformTemplate(template, {
      externalId: 'test',
      lambdaArn: arn,
    });

    expect(result).toContain('external_id = "test"');
    expect(result).toContain(`"${arn}"`);
    expect(result).not.toContain('<external-id>');
    expect(result).not.toContain('123456789012');
  });

  it('returns the template unchanged when no values are provided', () => {
    expect(interpolateTerraformTemplate(template, {})).toBe(template);
    expect(
      interpolateTerraformTemplate(template, { externalId: '', lambdaArn: '' }),
    ).toBe(template);
  });

  it('does not treat replacement-pattern characters in values specially', () => {
    const result = interpolateTerraformTemplate(template, {
      externalId: "$' $& $1",
    });

    expect(result).toContain('external_id = "$\' $& $1"');
  });

  it('leaves other principals and comments untouched', () => {
    const result = interpolateTerraformTemplate(template, {
      externalId: 'abc',
      lambdaArn: 'arn:aws:lambda:us-east-1:093235337669:function:f',
    });

    expect(result).toContain(
      'temporal_cloud_principals = [\n    "<principal-arn>",\n  ]',
    );
    expect(result).toContain('source = "terraform-modules/modules');
  });
});

describe('AgentCore provider validation', () => {
  const valid = {
    buildId: '1.0.0',
    provider: 'agentcore' as const,
    agentCoreEndpointArn:
      'arn:aws:bedrock-agentcore:us-west-2:123456789012:runtime/orders-abc123/runtime-endpoint/DEFAULT',
    iamRoleArn:
      'arn:aws:iam::123456789012:role/Temporal-Cloud-Serverless-Worker',
    roleExternalId: 'tmprl-00000000-0000-0000-0000-000000000000',
  };

  const errorPaths = (data: Record<string, unknown>): string[] => {
    const result = createVersionSchema.safeParse(data);
    if (result.success) return [];
    return result.error.issues.map((issue) => issue.path.join('.'));
  };

  it('accepts a Runtime Endpoint ARN with role and external id', () => {
    expect(createVersionSchema.safeParse(valid).success).toBe(true);
  });

  it('requires the endpoint ARN', () => {
    expect(errorPaths({ ...valid, agentCoreEndpointArn: '' })).toContain(
      'agentCoreEndpointArn',
    );
  });

  // The provider parses the runtime id and endpoint name out of the ARN, so a
  // bare Runtime ARN is rejected rather than silently failing at invoke time.
  it('rejects a Runtime ARN that is not a Runtime Endpoint ARN', () => {
    expect(
      errorPaths({
        ...valid,
        agentCoreEndpointArn:
          'arn:aws:bedrock-agentcore:us-west-2:123456789012:runtime/orders-abc123',
      }),
    ).toContain('agentCoreEndpointArn');
  });

  it('requires the IAM role and external id, as Lambda does', () => {
    const paths = errorPaths({ ...valid, iamRoleArn: '', roleExternalId: '' });
    expect(paths).toContain('iamRoleArn');
    expect(paths).toContain('roleExternalId');
  });

  it('does not require Lambda or Cloud Run fields', () => {
    expect(errorPaths(valid)).toEqual([]);
  });
});

describe('validateRegionValues', () => {
  const valid = {
    provider: 'lambda' as const,
    lambdaArn: 'arn:aws:lambda:us-east-1:123456789012:function:w',
    iamRoleArn: 'arn:aws:iam::123456789012:role/w',
    roleExternalId: 'demo',
    agentCoreEndpointArn: '',
    gcpProject: '',
    gcpRegion: '',
    gcpWorkerPool: '',
    gcpServiceAccount: '',
    modalAppName: '',
    modalFunctionName: '',
    modalEnvironment: '',
    modalWorkspaceId: '',
    modalAppVersion: '',
    minReplicas: 0,
    maxReplicas: 30,
    initialReplicas: 0,
    utilizationTarget: 0.8,
    scaleDownStabilization: '90s',
  };

  it('passes a region whose resource the schema accepts', () => {
    expect(validateRegionValues([{ regionId: 'east', values: valid }])).toEqual(
      {},
    );
  });

  it('reports a resource error the schema cannot see', () => {
    // A well-formed ARN in a region that is not offered as a replica.
    expect(
      validateRegionValues([
        {
          regionId: 'replica',
          values: valid,
          resourceError: { field: 'lambdaArn', message: 'not offered' },
        },
      ]),
    ).toEqual({ replica: { lambdaArn: ['not offered'] } });
  });

  it("puts the schema's own error on the field first", () => {
    const errors = validateRegionValues([
      {
        regionId: 'replica',
        values: { ...valid, lambdaArn: 'nope' },
        resourceError: { field: 'lambdaArn', message: 'not offered' },
      },
    ]);
    expect(errors.replica?.lambdaArn).toEqual(['Invalid Lambda ARN format']);
  });
});

describe('savesRegionGroups', () => {
  const entry = (regionId: string, scoped?: boolean) => ({
    regionId,
    values: { provider: 'lambda' as const } as never,
    scoped,
  });

  it('saves a single unscoped primary as a single-region Version', () => {
    expect(savesRegionGroups([entry('aws-us-east-1', false)])).toBe(false);
  });

  it('saves a primary and a replica as region groups', () => {
    expect(
      savesRegionGroups([
        entry('aws-us-east-1', false),
        entry('aws-us-west-2', true),
      ]),
    ).toBe(true);
  });

  it('saves a replica on its own as a region group', () => {
    expect(savesRegionGroups([entry('aws-us-west-2', true)])).toBe(true);
  });

  it('reads an entry with no scope as scoped, as the builder does', () => {
    expect(savesRegionGroups([entry('aws-us-west-2')])).toBe(true);
  });
});

describe('buildComputeConfigForRegions', () => {
  const EAST = 'aws-us-east-1';
  const WEST = 'aws-us-west-2';

  const lambda = (lambdaArn: string) => ({
    provider: 'lambda' as const,
    lambdaArn,
    iamRoleArn: 'arn:aws:iam::123456789012:role/worker',
    agentCoreEndpointArn: '',
    roleExternalId: '',
    gcpProject: '',
    gcpRegion: '',
    gcpWorkerPool: '',
    gcpServiceAccount: '',
    modalAppName: '',
    modalFunctionName: '',
    modalEnvironment: '',
    modalWorkspaceId: '',
    modalAppVersion: '',
    minReplicas: 0,
    maxReplicas: 30,
    initialReplicas: 0,
    utilizationTarget: 0.8,
    scaleDownStabilization: '90s',
  });

  const read = (group: { provider?: { details?: { data?: string } } }) =>
    JSON.parse(atob(group.provider?.details?.data ?? btoa('{}')));

  it('writes one group per region, each naming only its own', () => {
    // A group per region rather than one listing both: a Lambda ARN is
    // regional, so the two cannot share a group.
    const config = buildComputeConfigForRegions([
      {
        regionId: EAST,
        values: lambda('arn:aws:lambda:us-east-1:1:function:w'),
      },
      {
        regionId: WEST,
        values: lambda('arn:aws:lambda:us-west-2:1:function:w'),
      },
    ]);

    const groups = config.scalingGroups ?? {};
    expect(Object.keys(groups)).toEqual([EAST, WEST]);
    expect(groups[EAST].regionIds).toEqual([EAST]);
    expect(groups[WEST].regionIds).toEqual([WEST]);
  });

  it('keeps each region its own resource', () => {
    const config = buildComputeConfigForRegions([
      {
        regionId: EAST,
        values: lambda('arn:aws:lambda:us-east-1:1:function:w'),
      },
      {
        regionId: WEST,
        values: lambda('arn:aws:lambda:us-west-2:1:function:w'),
      },
    ]);

    const groups = config.scalingGroups ?? {};
    expect(read(groups[EAST]).arn).toBe(
      'arn:aws:lambda:us-east-1:1:function:w',
    );
    expect(read(groups[WEST]).arn).toBe(
      'arn:aws:lambda:us-west-2:1:function:w',
    );
  });

  it('does not write the hardcoded default group', () => {
    const config = buildComputeConfigForRegions([
      {
        regionId: EAST,
        values: lambda('arn:aws:lambda:us-east-1:1:function:w'),
      },
    ]);

    expect(Object.keys(config.scalingGroups ?? {})).not.toContain('default');
  });

  it('saves the primary as the unscoped default group, beside a scoped replica', () => {
    // The PRD's upgrade path: the existing default group stays as it was and
    // a group scoped to the replica is added beside it.
    const config = buildComputeConfigForRegions([
      {
        regionId: EAST,
        values: lambda('arn:aws:lambda:us-east-1:1:function:w'),
        scoped: false,
      },
      {
        regionId: WEST,
        values: lambda('arn:aws:lambda:us-west-2:1:function:w'),
      },
    ]);

    const groups = config.scalingGroups ?? {};
    expect(Object.keys(groups)).toEqual(['default', WEST]);
    expect(groups.default.regionIds).toBeUndefined();
    expect(groups[WEST].regionIds).toEqual([WEST]);
  });

  it('writes nothing for no regions, rather than an empty default', () => {
    expect(buildComputeConfigForRegions([]).scalingGroups).toEqual({});
  });
});

describe('formValuesFromGroup', () => {
  it('reads a saved Lambda group back into the values that built it', () => {
    const config = buildComputeConfigForRegions([
      {
        regionId: 'aws-us-west-2',
        values: {
          provider: 'lambda',
          lambdaArn: 'arn:aws:lambda:us-west-2:123456789012:function:w',
          iamRoleArn: 'arn:aws:iam::123456789012:role/w',
          roleExternalId: 'demo',
          agentCoreEndpointArn: '',
          gcpProject: '',
          gcpRegion: '',
          gcpWorkerPool: '',
          gcpServiceAccount: '',
          modalAppName: '',
          modalFunctionName: '',
          modalEnvironment: '',
          modalWorkspaceId: '',
          modalAppVersion: '',
          minReplicas: 0,
          maxReplicas: 30,
          initialReplicas: 0,
          utilizationTarget: 0.8,
          scaleDownStabilization: '90s',
          scaleUpCooloffMs: 5000,
        },
      },
    ]);

    expect(
      formValuesFromGroup(config.scalingGroups?.['aws-us-west-2']),
    ).toMatchObject({
      provider: 'lambda',
      lambdaArn: 'arn:aws:lambda:us-west-2:123456789012:function:w',
      iamRoleArn: 'arn:aws:iam::123456789012:role/w',
      roleExternalId: 'demo',
      scaleUpCooloffMs: 5000,
    });
  });

  it('reads a saved Modal group back into the values that built it', () => {
    const config = buildComputeConfigForRegions([
      {
        regionId: 'aws-us-west-2',
        values: {
          provider: 'modal',
          lambdaArn: '',
          iamRoleArn: '',
          roleExternalId: '',
          agentCoreEndpointArn: '',
          gcpProject: '',
          gcpRegion: '',
          gcpWorkerPool: '',
          gcpServiceAccount: '',
          modalAppName: 'temporal-sprint-demo',
          modalFunctionName: 'temporal_worker',
          modalEnvironment: 'compute-testing',
          modalWorkspaceId: '',
          modalAppVersion: '3',
          minReplicas: 0,
          maxReplicas: 30,
          initialReplicas: 0,
          utilizationTarget: 0.8,
          scaleDownStabilization: '90s',
        },
      },
    ]);

    expect(
      formValuesFromGroup(config.scalingGroups?.['aws-us-west-2']),
    ).toMatchObject({
      provider: 'modal',
      modalAppName: 'temporal-sprint-demo',
      modalFunctionName: 'temporal_worker',
      modalEnvironment: 'compute-testing',
      modalAppVersion: '3',
    });
  });

  it('reads no group as no provider, not as Lambda', () => {
    expect(formValuesFromGroup(undefined)).toMatchObject({
      provider: undefined,
      lambdaArn: '',
      iamRoleArn: '',
    });
  });

  it('reads a provider type this UI does not know as no provider', () => {
    expect(
      formValuesFromGroup({ providerType: 'acme-compute' }).provider,
    ).toBeUndefined();
    expect(
      formValuesFromGroup({ provider: { type: 'acme-compute' } }).provider,
    ).toBeUndefined();
  });

  it('reads the fields of a group saved with the short provider name', () => {
    const data = btoa(
      JSON.stringify({
        arn: 'arn:aws:lambda:us-east-1:123456789012:function:worker',
        role: 'arn:aws:iam::123456789012:role/invoke',
        role_external_id: 'external',
      }),
    );
    expect(
      formValuesFromGroup({
        provider: {
          type: 'lambda',
          details: { metadata: { encoding: btoa('json/plain') }, data },
        },
      }),
    ).toMatchObject({
      provider: 'lambda',
      lambdaArn: 'arn:aws:lambda:us-east-1:123456789012:function:worker',
      iamRoleArn: 'arn:aws:iam::123456789012:role/invoke',
      roleExternalId: 'external',
    });
  });

  it('reads the provider from the group, in either spelling', () => {
    expect(
      formValuesFromGroup({ providerType: 'gcp-cloud-run' }).provider,
    ).toBe('cloud-run');
    expect(
      formValuesFromGroup({ provider: { type: 'aws-agentcore' } }).provider,
    ).toBe('agentcore');
    expect(formValuesFromGroup({ providerType: 'lambda' }).provider).toBe(
      'lambda',
    );
  });

  it('keeps a saved group name, so an edit updates it in place', () => {
    const group = { provider: { type: 'aws-lambda' } };
    expect(
      Object.keys(
        buildComputeConfigForRegions([
          {
            regionId: 'aws-us-east-1',
            values: {
              ...formValuesFromGroup(group),
              provider: 'lambda',
            } as never,
            scoped: false,
            name: 'primary-workers',
          },
          {
            regionId: 'aws-us-west-2',
            values: {
              ...formValuesFromGroup(group),
              provider: 'lambda',
            } as never,
            name: 'secondary',
          },
        ]).scalingGroups ?? {},
      ),
    ).toEqual(['primary-workers', 'secondary']);
  });
});

describe('savedComputeProvider', () => {
  const group = (type: string) => ({ provider: { type } });

  it('gives the provider that every group uses', () => {
    expect(
      savedComputeProvider({
        scalingGroups: {
          default: group('aws-lambda'),
          'aws-us-west-2': group('lambda'),
        },
      }),
    ).toBe('lambda');
  });

  it('has no provider when there is no group', () => {
    expect(savedComputeProvider(undefined)).toBeUndefined();
    expect(savedComputeProvider({ scalingGroups: {} })).toBeUndefined();
  });

  it('has no provider when one group has a provider this UI does not know', () => {
    expect(
      savedComputeProvider({
        scalingGroups: {
          default: group('aws-lambda'),
          'aws-us-west-2': group('acme-compute'),
        },
      }),
    ).toBeUndefined();
    expect(
      savedComputeProvider({
        scalingGroups: {
          default: group('acme-compute'),
          'aws-us-west-2': group('aws-lambda'),
        },
      }),
    ).toBeUndefined();
  });

  it('has no provider when the groups use different providers', () => {
    expect(
      savedComputeProvider({
        scalingGroups: {
          default: group('aws-lambda'),
          'aws-us-west-2': group('aws-agentcore'),
        },
      }),
    ).toBeUndefined();
  });
});
