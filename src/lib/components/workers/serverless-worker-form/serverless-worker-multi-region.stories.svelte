<script lang="ts" module>
  import { defineMeta } from '@storybook/addon-svelte-csf';

  import { buildLambdaComputeConfig } from '$lib/services/deployments-service';
  import type { ComputeConfig } from '$lib/types/deployments';
  import {
    type ComputeProviderConfig,
    configuredRegions,
    deployRegionsFor,
  } from '$lib/utilities/compute-provider-config';

  import {
    computeRegionsFor,
    scalingGroupSlots,
    scalingGroupsToRemove,
    splitHighAvailabilityGroups,
  } from './multi-region';
  import {
    buildComputeConfigForRegions,
    formValuesFromGroup,
    type RegionComputeValues,
  } from './shared';

  import ComputeProviderPerRegion from './compute-provider-per-region.svelte';
  import CreateVersionForm from './create-version-form.svelte';
  import EditVersionForm from './edit-version-form.svelte';
  import ServerlessWorkerCreateForm from './serverless-worker-create-form.svelte';

  type Topology = 'single' | 'multi';
  type StoryArgs = {
    namespace: Topology;
  };

  const { Story } = defineMeta({
    title: 'Application/Workers/Multi-Region/Forms',
    args: { namespace: 'multi' },
    argTypes: {
      namespace: {
        name: 'Namespace',
        control: {
          type: 'inline-radio',
          labels: { single: 'Single region', multi: 'Multi-region' },
        },
        options: ['single', 'multi'],
      },
    },
  });

  const EAST = { regionId: 'aws-us-east-1', providerRegion: 'us-east-1' };
  const WEST = { regionId: 'aws-us-west-2', providerRegion: 'us-west-2' };

  /**
   * The one prop a host passes to the worker deployment pages. Temporal Cloud
   * builds it per Namespace: the Namespace's cloud decides the providers, and
   * its regions and replicas decide the regions.
   */
  const providerConfigFor = (namespace: Topology): ComputeProviderConfig =>
    namespace === 'multi'
      ? {
          providers: [{ value: 'lambda' }, { value: 'agentcore' }],
          regions: [
            { ...EAST, role: 'primary' },
            { ...WEST, role: 'replica' },
          ],
        }
      : {
          providers: [
            { value: 'lambda' },
            { value: 'cloud-run', deployRegions: ['us-central1', 'us-east1'] },
          ],
          regions: [{ ...EAST, role: 'primary' }],
        };

  /** What each page derives from the config before it renders a form. */
  const formPropsFor = (namespace: Topology) => {
    const config = providerConfigFor(namespace);
    return {
      computeProviders: config.providers,
      initialProvider: 'lambda' as const,
      gcpRegions: deployRegionsFor(config, 'cloud-run'),
      regions: computeRegionsFor(configuredRegions(config), 'lambda'),
    };
  };

  const namespace = 'orders.a1b2c';

  const noop = async () => {};

  const editInitialData = {
    provider: 'lambda' as const,
    lambdaArn: 'arn:aws:lambda:us-east-1:123456789012:function:orders-worker',
    iamRoleArn:
      'arn:aws:iam::123456789012:role/Temporal-Cloud-Serverless-Worker',
    roleExternalId: 'tmprl-a1b2c3d4-e5f6-7890-abcd-ef1234567890',
  };

  /**
   * A Version saved before the Namespace had a replica: one unscoped group,
   * which the server also uses in the replica's region.
   */
  const catchAllConfig: ComputeConfig = buildLambdaComputeConfig(
    editInitialData.lambdaArn,
    editInitialData.iamRoleArn,
    { roleExternalId: editInitialData.roleExternalId },
  );

  /** The edit page's region props for a saved config, as the page derives them. */
  const editPropsFor = (computeConfig: ComputeConfig) => {
    const ids = {
      primaryRegionId: EAST.regionId,
      replicaRegionId: WEST.regionId,
    };
    const groups = splitHighAvailabilityGroups(computeConfig, {
      ...ids,
      catchAllServesReplica: true,
    });
    const slots = scalingGroupSlots(groups, ids);
    return {
      initialPrimary: {
        ...formValuesFromGroup(groups.primary?.group),
        provider: 'lambda' as const,
      },
      initialReplica: groups.replica
        ? formValuesFromGroup(groups.replica.group)
        : undefined,
      primaryGroup: slots.primary,
      replicaGroup: slots.replica,
      initialRunsInPrimary: !!groups.primary || !groups.replica,
      enabledRegionIds: groups.replica ? [WEST.regionId] : [],
    };
  };

  /** What a save sends: the groups it writes and the ones it removes. */
  const savePayload = (regionValues: RegionComputeValues[] | undefined) => {
    if (!regionValues) return '';
    const next = buildComputeConfigForRegions(regionValues);
    const groups = Object.fromEntries(
      Object.entries(next.scalingGroups ?? {}).map(([name, group]) => [
        name,
        {
          regionIds: group.regionIds ?? [],
          lambdaArn: formValuesFromGroup(group).lambdaArn,
        },
      ]),
    );
    return JSON.stringify(
      {
        scalingGroups: groups,
        removeScalingGroups: scalingGroupsToRemove(catchAllConfig, next),
      },
      null,
      2,
    );
  };
</script>

<script lang="ts">
  let regionValues = $state<RegionComputeValues[]>([]);
</script>

<Story name="Create Deployment">
  {#snippet template(args: StoryArgs)}
    {#key `${args.namespace}`}
      <div class="p-4">
        <ServerlessWorkerCreateForm
          onSubmit={noop}
          onSuccess={() => {}}
          cancelHref="#"
          {namespace}
          {...formPropsFor(args.namespace)}
        />
      </div>
    {/key}
  {/snippet}
</Story>

<Story name="Create Version">
  {#snippet template(args: StoryArgs)}
    {#key `${args.namespace}`}
      <div class="p-4">
        <CreateVersionForm
          deploymentName="orders-worker"
          onSubmit={noop}
          cancelHref="#"
          {namespace}
          {...formPropsFor(args.namespace)}
        />
      </div>
    {/key}
  {/snippet}
</Story>

<Story name="Edit Version">
  {#snippet template(args: StoryArgs)}
    {#key args.namespace}
      <div class="p-4">
        <EditVersionForm
          deploymentName="orders-worker"
          buildId="2.4.0"
          initialData={editInitialData}
          onSubmit={noop}
          onDelete={() => {}}
          cancelHref="#"
          {namespace}
          {...formPropsFor(args.namespace)}
        />
      </div>
    {/key}
  {/snippet}
</Story>

<!-- The edit page's regions for a Version saved before its Namespace had a
     replica, beside what a save would send for them. -->
<Story name="Edit Version, replica on the catch-all">
  {#snippet template()}
    {@const formProps = formPropsFor('multi')}
    <div class="flex gap-6 p-4">
      <div class="min-w-0 max-w-[45rem] flex-1">
        <ComputeProviderPerRegion
          {namespace}
          regions={formProps.regions}
          computeProviders={formProps.computeProviders}
          deploymentName="orders-worker"
          buildId="2.4.0"
          bind:regionValues
          {...editPropsFor(catchAllConfig)}
        />
      </div>
      <div class="w-96 shrink-0">
        <h3 class="mb-2 text-sm font-medium">What Save sends</h3>
        <pre class="overflow-auto text-xs">{savePayload(regionValues)}</pre>
      </div>
    </div>
  {/snippet}
</Story>
