import { describe, expect, it, test } from 'vitest';

import {
  computeRegionsFor,
  previewSlot,
  regionServerErrors,
  regionValuesOnCatchAll,
  replicaRegionFor,
  resourceRegion,
  scalingGroupSlots,
  scalingGroupsToRemove,
  shortResourceName,
  splitHighAvailabilityGroups,
  suggestRegionalArn,
  truncateMiddle,
} from './multi-region';

describe('suggestRegionalArn', () => {
  test('swaps the Region of a Lambda ARN, keeping the qualifier', () => {
    expect(
      suggestRegionalArn(
        'arn:aws:lambda:us-east-1:123456789012:function:orders-worker:17',
        'us-west-2',
      ),
    ).toBe('arn:aws:lambda:us-west-2:123456789012:function:orders-worker:17');
  });

  test('swaps the Region of an AgentCore endpoint ARN', () => {
    expect(
      suggestRegionalArn(
        'arn:aws:bedrock-agentcore:eu-central-1:123456789012:runtime/orders',
        'eu-west-1',
      ),
    ).toBe('arn:aws:bedrock-agentcore:eu-west-1:123456789012:runtime/orders');
  });

  test('returns empty for partial or region-less input', () => {
    expect(suggestRegionalArn('', 'us-west-2')).toBe('');
    expect(suggestRegionalArn('arn:aws:lambda:us-ea', 'us-west-2')).toBe('');
    expect(
      suggestRegionalArn('arn:aws:iam::123456789012:role/x', 'us-west-2'),
    ).toBe('');
  });
});

describe('shortResourceName', () => {
  test('keeps the function name and qualifier of a Lambda ARN', () => {
    expect(
      shortResourceName(
        'arn:aws:lambda:us-east-1:123456789012:function:orders-worker:17',
      ),
    ).toBe('orders-worker:17');
  });

  test('keeps the last segment of other ARNs and names', () => {
    expect(
      shortResourceName('arn:aws:iam::123456789012:role/Temporal-Worker'),
    ).toBe('Temporal-Worker');
    expect(shortResourceName('projects/p/workerPools/orders')).toBe('orders');
  });
});

describe('previewSlot', () => {
  test('is missing without a value', () => {
    expect(previewSlot('')).toEqual({ value: '', state: 'missing' });
  });

  test('shortens the value and keeps the given state', () => {
    expect(
      previewSlot(
        'arn:aws:lambda:us-west-2:123456789012:function:orders-worker:17',
        'suggested',
      ),
    ).toEqual({
      value: 'orders-worker:17',
      full: 'arn:aws:lambda:us-west-2:123456789012:function:orders-worker:17',
      state: 'suggested',
    });
  });
});

describe('truncateMiddle', () => {
  test('leaves short values alone', () => {
    expect(truncateMiddle('1.0.0')).toBe('1.0.0');
  });

  test('keeps the start and end of long values', () => {
    const value = truncateMiddle('7706e295-b501-4d44-9fec-1ce52ccbe92b');
    expect(value).toBe('7706e295…ccbe92b');
    expect(value).toHaveLength(16);
  });
});

describe('computeRegionsFor', () => {
  it('puts the primary first whatever order the regions arrive in', () => {
    expect(
      computeRegionsFor(
        [
          { regionId: 'aws-us-west-2', role: 'replica' },
          { regionId: 'aws-us-east-1', role: 'primary' },
        ],
        'lambda',
      ),
    ).toEqual([
      {
        id: 'aws-us-east-1',
        role: 'primary',
        label: undefined,
        provider: 'lambda',
      },
      {
        id: 'aws-us-west-2',
        role: 'replica',
        label: undefined,
        provider: 'lambda',
      },
    ]);
  });

  it('keeps the label a consumer supplied', () => {
    const [region] = computeRegionsFor(
      [{ regionId: 'aws-us-east-1', role: 'primary', label: 'us-east-1' }],
      'lambda',
    );
    expect(region.label).toBe('us-east-1');
  });

  it('keeps the provider region name a consumer supplied', () => {
    const [region] = computeRegionsFor(
      [
        {
          regionId: 'aws-us-east-1',
          role: 'primary',
          providerRegion: 'us-east-1',
        },
      ],
      'lambda',
    );
    expect(region).toMatchObject({
      label: undefined,
      providerRegion: 'us-east-1',
    });
  });
});

describe('regionServerErrors', () => {
  const regions = computeRegionsFor(
    [
      { regionId: 'aws-us-east-1', role: 'primary' },
      { regionId: 'aws-us-west-2', role: 'replica' },
    ],
    'lambda',
  );

  it('places an error under the region its group key names', () => {
    expect(
      regionServerErrors(
        'aws-us-west-2: cannot connect to the compute provider',
        regions,
      ),
    ).toEqual({ 'aws-us-west-2': 'cannot connect to the compute provider' });
  });

  it.each([
    ['no error', undefined],
    ['an error that names no region', 'something went wrong'],
    ['a region without the separator', 'aws-us-west-2 is unreachable'],
  ])('places nothing for %s', (_name, error) => {
    expect(regionServerErrors(error, regions)).toEqual({});
  });

  it('places an error on the default group under the primary', () => {
    // The primary saves as the default group, so the server names it so.
    expect(regionServerErrors('default: access denied', regions)).toEqual({
      'aws-us-east-1': 'access denied',
    });
  });

  it('places nothing without regions', () => {
    expect(regionServerErrors('aws-us-east-1: denied', undefined)).toEqual({});
  });
});

describe('resourceRegion', () => {
  const fields = (over: Partial<Record<string, string>>) => ({
    lambdaArn: '',
    agentCoreEndpointArn: '',
    gcpRegion: '',
    ...over,
  });

  it('reads the region from a Lambda ARN', () => {
    expect(
      resourceRegion(
        'lambda',
        fields({
          lambdaArn: 'arn:aws:lambda:us-west-2:123456789012:function:w',
        }),
      ),
    ).toBe('us-west-2');
  });

  it('reads the region from an AgentCore endpoint ARN', () => {
    expect(
      resourceRegion(
        'agentcore',
        fields({
          agentCoreEndpointArn:
            'arn:aws:bedrock-agentcore:eu-west-1:123456789012:runtime/r/runtime-endpoint/e',
        }),
      ),
    ).toBe('eu-west-1');
  });

  it('takes a Cloud Run worker pool region as it is', () => {
    expect(
      resourceRegion('cloud-run', fields({ gcpRegion: 'us-central1' })),
    ).toBe('us-central1');
  });

  it.each([
    ['an empty ARN', ''],
    ['a partial ARN', 'arn:aws:lambda:'],
    ['something else', 'orders-worker'],
  ])('has no region for %s', (_name, lambdaArn) => {
    expect(resourceRegion('lambda', fields({ lambdaArn }))).toBeUndefined();
  });
});

describe('replicaRegionFor', () => {
  const options = computeRegionsFor(
    [
      {
        regionId: 'aws-us-west-2',
        providerRegion: 'us-west-2',
        role: 'replica',
      },
      {
        regionId: 'aws-us-west-1',
        providerRegion: 'us-west-1',
        role: 'replica',
      },
    ],
    'lambda',
  );

  it('finds the offered region by its provider region name', () => {
    expect(replicaRegionFor('us-west-1', options)?.id).toBe('aws-us-west-1');
  });

  it('finds nothing for a region that is not offered', () => {
    // e.g. a replica pointed back at the primary's region
    expect(replicaRegionFor('us-east-1', options)).toBeUndefined();
  });

  it('finds nothing before a resource names a region', () => {
    expect(replicaRegionFor(undefined, options)).toBeUndefined();
  });
});

describe('splitHighAvailabilityGroups', () => {
  const EAST = 'aws-us-east-1';
  const WEST = 'aws-us-west-2';
  const regions = { primaryRegionId: EAST, replicaRegionId: WEST };
  const config = (groups: Record<string, { regionIds?: string[] }>) => ({
    scalingGroups: groups,
  });

  it('reads the unscoped group as the primary and the scoped one as the replica', () => {
    const { primary, replica } = splitHighAvailabilityGroups(
      config({ default: {}, secondary: { regionIds: [WEST] } }),
      regions,
    );
    expect(primary?.name).toBe('default');
    expect(replica?.name).toBe('secondary');
  });

  it('reads a lone catch-all as serving the replica too, for a regional provider', () => {
    const { primary, replica } = splitHighAvailabilityGroups(
      config({ default: {} }),
      { ...regions, catchAllServesReplica: true },
    );
    expect(primary?.name).toBe('default');
    expect(replica?.name).toBe('default');
  });

  it('keeps a lone catch-all on the primary only, for a provider with its own section', () => {
    const { primary, replica } = splitHighAvailabilityGroups(
      config({ default: {} }),
      regions,
    );
    expect(primary?.name).toBe('default');
    expect(replica).toBeUndefined();
  });

  it('has no replica when only a group scoped elsewhere is saved', () => {
    const { primary, replica } = splitHighAvailabilityGroups(
      config({ central: { regionIds: ['aws-us-central-1'] } }),
      regions,
    );
    expect(primary?.name).toBe('central');
    expect(replica).toBeUndefined();
  });

  it('takes a group scoped elsewhere as the primary when none is unscoped', () => {
    const { primary, replica } = splitHighAvailabilityGroups(
      config({
        central: { regionIds: ['aws-us-central-1'] },
        west: { regionIds: [WEST] },
      }),
      regions,
    );
    expect(primary?.name).toBe('central');
    expect(replica?.name).toBe('west');
  });

  it('reads a single-region Namespace as a primary only', () => {
    const { primary, replica } = splitHighAvailabilityGroups(
      config({ default: {} }),
      { primaryRegionId: EAST },
    );
    expect(primary?.name).toBe('default');
    expect(replica).toBeUndefined();
  });

  it('reads a group named default but scoped to the replica as the replica', () => {
    const { primary, replica } = splitHighAvailabilityGroups(
      config({ default: { regionIds: [WEST] } }),
      regions,
    );
    expect(primary).toBeUndefined();
    expect(replica?.name).toBe('default');
  });

  it('gives the unscoped group to the replica when the primary has its own', () => {
    const { primary, replica } = splitHighAvailabilityGroups(
      config({ default: {}, 'aws-us-west-2': { regionIds: [WEST] } }),
      { primaryRegionId: WEST, replicaRegionId: EAST },
    );
    expect(primary?.name).toBe('aws-us-west-2');
    expect(replica?.name).toBe('default');
  });
});

describe('scalingGroupSlots', () => {
  const EAST = 'aws-us-east-1';
  const WEST = 'aws-us-west-2';
  const regions = { primaryRegionId: EAST, replicaRegionId: WEST };
  const entry = (name: string, regionIds: string[] = []) => ({
    name,
    regionIds,
    group: {},
  });

  it('saves a new Version as an unscoped default and a scoped replica', () => {
    expect(scalingGroupSlots({}, regions)).toEqual({
      primary: { name: 'default', scoped: false },
      replica: { name: WEST, scoped: true },
    });
  });

  it('keeps the name and scope of each saved group', () => {
    expect(
      scalingGroupSlots(
        { primary: entry('east', [EAST]), replica: entry('default') },
        regions,
      ),
    ).toEqual({
      primary: { name: 'east', scoped: true },
      replica: { name: 'default', scoped: false },
    });
  });

  it('scopes a new primary under its region when the replica holds default', () => {
    expect(
      scalingGroupSlots({ replica: entry('default', [WEST]) }, regions),
    ).toEqual({
      primary: { name: EAST, scoped: true },
      replica: { name: 'default', scoped: true },
    });
  });

  it('saves a replica read from the catch-all to its own scoped group', () => {
    const catchAll = entry('default');
    expect(
      scalingGroupSlots({ primary: catchAll, replica: catchAll }, regions),
    ).toEqual({
      primary: { name: 'default', scoped: false },
      replica: { name: WEST, scoped: true, onCatchAll: true },
    });
  });

  it('has no replica slot without a Namespace replica', () => {
    expect(scalingGroupSlots({}, { primaryRegionId: EAST })).toEqual({
      primary: { name: 'default', scoped: false },
    });
  });
});

describe('regionValuesOnCatchAll', () => {
  const EAST = 'aws-us-east-1';
  const WEST = 'aws-us-west-2';
  const values = (lambdaArn: string, iamRoleArn = 'arn:aws:iam::1:role/a') => ({
    provider: 'lambda' as const,
    lambdaArn,
    agentCoreEndpointArn: '',
    iamRoleArn,
    roleExternalId: 'external',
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
    maxReplicas: 1,
    initialReplicas: 0,
    utilizationTarget: 0.8,
    scaleDownStabilization: '5m',
  });
  const A = 'arn:aws:lambda:us-east-1:1:function:a';
  const B = 'arn:aws:lambda:us-east-1:1:function:b';
  const WEST_A = 'arn:aws:lambda:us-west-2:1:function:a';
  const primary = (lambdaArn: string) => ({
    regionId: EAST,
    scoped: false,
    name: 'default',
    values: values(lambdaArn),
  });
  const replica = (lambdaArn: string, iamRoleArn?: string) => ({
    regionId: WEST,
    scoped: true,
    name: WEST,
    values: values(lambdaArn, iamRoleArn),
  });
  const options = { replicaRegionId: WEST, loadedReplica: values(A) };

  it('leaves an unchanged replica on the catch-all', () => {
    expect(regionValuesOnCatchAll([primary(A), replica(A)], options)).toEqual([
      primary(A),
    ]);
  });

  it('lets a primary edit reach the replica it loaded with', () => {
    expect(regionValuesOnCatchAll([primary(B), replica(A)], options)).toEqual([
      primary(B),
    ]);
  });

  it('leaves a replica equal to the edited primary on the catch-all', () => {
    expect(regionValuesOnCatchAll([primary(B), replica(B)], options)).toEqual([
      primary(B),
    ]);
  });

  it('writes a replica group when its values differ', () => {
    const entries = [primary(A), replica(WEST_A)];
    expect(regionValuesOnCatchAll(entries, options)).toEqual(entries);
  });

  it('writes a replica group when only its settings differ', () => {
    const entries = [primary(A), replica(A, 'arn:aws:iam::1:role/b')];
    expect(regionValuesOnCatchAll(entries, options)).toEqual(entries);
  });

  it('scopes the primary to its region when the replica is off', () => {
    expect(regionValuesOnCatchAll([primary(A)], options)).toEqual([
      { ...primary(A), scoped: true },
    ]);
  });

  it('keeps a replica that runs alone', () => {
    const entries = [replica(A)];
    expect(regionValuesOnCatchAll(entries, options)).toEqual(entries);
  });
});

describe('scalingGroupsToRemove', () => {
  const config = (...names: string[]) => ({
    scalingGroups: Object.fromEntries(names.map((name) => [name, {}])),
  });

  it("removes a third group, so the saved config has only the form's two", () => {
    expect(
      scalingGroupsToRemove(
        config('default', 'aws-us-east-1', 'aws-us-west-2'),
        config('default', 'aws-us-west-2'),
      ),
    ).toEqual(['aws-us-east-1']);
  });

  it('removes every scoped group when high availability is turned off', () => {
    expect(
      scalingGroupsToRemove(
        config('default', 'aws-us-east-1', 'aws-us-west-2'),
        config('default'),
      ),
    ).toEqual(['aws-us-east-1', 'aws-us-west-2']);
  });

  it('replaces a primary saved under a region name with default', () => {
    expect(
      scalingGroupsToRemove(
        config('aws-us-east-1', 'aws-us-west-2'),
        config('default', 'aws-us-west-2'),
      ),
    ).toEqual(['aws-us-east-1']);
  });

  it('removes nothing from a Version with no saved config', () => {
    expect(scalingGroupsToRemove(undefined, config('default'))).toEqual([]);
  });
});
