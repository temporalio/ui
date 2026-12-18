<script lang="ts">
  import { fade, slide } from 'svelte/transition';

  import { tick, untrack } from 'svelte';

  import Alert from '$lib/holocene/alert.svelte';
  import Button from '$lib/holocene/button.svelte';
  import ToggleSwitch from '$lib/holocene/toggle-switch.svelte';
  import Tooltip from '$lib/holocene/tooltip.svelte';
  import { translate } from '$lib/i18n/translate';

  import { COMPUTE_PROVIDERS } from './compute-providers';
  import type { ComputeSection } from './fields/types';
  import { motion } from './motion';
  import {
    type ComputeRegion,
    highAvailabilityRegionValues,
    lambdaArnPlaceholderFor,
    type PreviewRegion,
    previewSlot,
    regionPreview,
    resourceRegion,
    resourceValue,
    type ScalingGroupSlot,
    suggestRegionalArn,
  } from './multi-region';
  import {
    type ComputeFieldErrors,
    type ComputeFormValues,
    type ComputeInitialValues,
    type ComputeProviderOption,
    type ComputeProviderValue,
    defaultScaleDownStabilization,
    fieldValuesWith,
    type RegionComputeValues,
  } from './shared';

  import ComputeFields from './compute-fields.svelte';
  import ComputeProviderPicker from './compute-provider-picker.svelte';
  import FailoverPreview from './failover-preview.svelte';
  import RegionBlock from './region-block.svelte';
  import RegionsHeading from './regions-heading.svelte';

  interface Props {
    namespace: string;
    /**
     * The Namespace's regions, primary first. Without high availability the
     * compute runs in the primary.
     */
    regions: readonly ComputeRegion[];
    computeProviders?: readonly ComputeProviderOption[];
    deploymentName?: string;
    buildId?: string;
    /**
     * Out: the compute each region saves. One entry without high availability,
     * two with it.
     */
    regionValues?: RegionComputeValues[];
    /** Field errors per region, keyed by region id. */
    regionErrors?: Record<string, ComputeFieldErrors>;
    /** A server error that names one region, keyed by region id. */
    regionServerErrors?: Record<string, string>;
    /** The form's server error, for a provider that draws its own section. */
    sectionServerError?: string;
    /** Credential components supplied by the consumer, keyed by provider. */
    credentials?: Partial<Record<ComputeProviderValue, ComputeSection>>;
    /**
     * The saved state of the replica toggle, when editing: a non-empty list
     * starts it on, an empty list starts it off. Left out, as on a new
     * Version, the replica starts on when the form can fill it in from the
     * primary, because a failover to a region without compute is an outage.
     */
    enabledRegionIds?: readonly string[];
    /** The primary's saved values, when editing. */
    initialPrimary?: ComputeInitialValues;
    /** The replica's saved values, when editing a Version that has one. */
    initialReplica?: ComputeInitialValues;
    /** Where the primary saves, when editing. A new Version saves `default`. */
    primaryGroup?: ScalingGroupSlot;
    /** Where the replica saves, when editing. A new one is named for its region. */
    replicaGroup?: ScalingGroupSlot;
    /**
     * False when editing a Version with compute only in the replica. The
     * primary then starts with no Serverless Workers.
     */
    initialRunsInPrimary?: boolean;
  }

  let {
    namespace,
    regions,
    computeProviders,
    deploymentName,
    buildId,
    regionValues = $bindable([]),
    regionErrors = {},
    regionServerErrors = {},
    sectionServerError,
    credentials,
    enabledRegionIds,
    initialPrimary,
    initialReplica,
    primaryGroup,
    replicaGroup,
    initialRunsInPrimary = true,
  }: Props = $props();

  let provider = $state<ComputeProviderValue>(
    untrack(() => initialPrimary?.provider ?? regions[0].provider),
  );

  const emptyEntry = () => ({
    lambdaArn: '',
    agentCoreEndpointArn: '',
    iamRoleArn: '',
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
    scaleDownStabilization: defaultScaleDownStabilization,
    scaleUpCooloffMs: undefined as number | undefined,
    scaleUpBacklogThreshold: undefined as number | undefined,
    maxWorkerLifetimeMs: undefined as number | undefined,
    metricsPollIntervalMs: undefined as number | undefined,
  });

  type Entry = ReturnType<typeof emptyEntry>;

  /** An empty entry with whatever saved values there are. */
  const withInitial = (initial: ComputeInitialValues | undefined): Entry => {
    const entry = emptyEntry();
    if (!initial) return entry;
    for (const key of Object.keys(entry) as (keyof Entry)[]) {
      const value = initial[key as keyof ComputeInitialValues];
      if (value !== undefined) (entry as Record<string, unknown>)[key] = value;
    }
    return entry;
  };

  const primaryRegion = $derived(regions[0]);

  const INHERITED_FIELDS = [
    'iamRoleArn',
    'roleExternalId',
    'gcpProject',
    'gcpServiceAccount',
    'minReplicas',
    'maxReplicas',
    'initialReplicas',
    'utilizationTarget',
    'scaleDownStabilization',
    'scaleUpCooloffMs',
    'scaleUpBacklogThreshold',
    'maxWorkerLifetimeMs',
    'metricsPollIntervalMs',
  ] as const;

  /**
   * A provider with its own section edits one group. When a saved Version has
   * that group only in the replica, the section edits it there and saves it
   * back to the replica's slot.
   */
  const sectionInReplica = untrack(
    () =>
      !initialRunsInPrimary &&
      !!initialReplica &&
      !!COMPUTE_PROVIDERS[provider].section,
  );

  /**
   * A saved replica group beside the primary. A provider with its own section
   * shows only one group, so the save keeps this one as it was saved rather
   * than deleting a group the person never saw.
   */
  const keepsSavedReplica = untrack(
    () =>
      initialRunsInPrimary &&
      !!initialReplica &&
      !!COMPUTE_PROVIDERS[provider].section,
  );

  let primary = $state(
    untrack(() =>
      withInitial(sectionInReplica ? initialReplica : initialPrimary),
    ),
  );

  /**
   * The replica inherits the primary's Access and Scaling until customized.
   * Its resource ARN is suggested from the primary's until the user edits it.
   */
  let replica = $state(
    untrack(() => {
      const saved = withInitial(initialReplica);
      return {
        ...saved,
        // A saved replica whose settings differ from the primary's has its
        // own, so editing it must not quietly take the primary's.
        customized:
          !!initialReplica &&
          INHERITED_FIELDS.some((field) => saved[field] !== primary[field]),
        lambdaArnOverride: initialReplica?.lambdaArn || undefined,
        agentCoreEndpointArnOverride:
          initialReplica?.agentCoreEndpointArn || undefined,
      };
    }),
  );

  let runsInPrimary = $state(untrack(() => initialRunsInPrimary));

  /**
   * A saved replica with no group of its own runs the primary's catch-all, the
   * Version's config from before the Namespace had a replica. It shows and
   * saves as the primary's until someone edits it.
   */
  let followsPrimary = $state(untrack(() => !!replicaGroup?.onCatchAll));

  /**
   * The Namespace's replica. The replica's group is scoped to it, because the
   * worker controller picks a group by matching its own region, not by trying
   * one resource and falling back to another.
   */
  const replicaRegion = $derived(
    regions.find(({ role }) => role === 'replica'),
  );
  const replicaLabel = $derived(
    replicaRegion ? (replicaRegion.label ?? replicaRegion.id) : '',
  );
  const replicaKey = $derived(replicaRegion?.id ?? 'replica');
  /** The user's or the saved choice. Undefined until one is made. */
  let replicaChoice = $state<boolean | undefined>(
    untrack(() => (enabledRegionIds ? enabledRegionIds.length > 0 : undefined)),
  );
  /**
   * Where the user's own replica resource goes, per provider, when the form
   * suggests one. A regional ARN can be suggested for another region; a Cloud
   * Run worker pool cannot, so it has none.
   */
  const REPLICA_RESOURCE_OVERRIDE: Record<
    ComputeProviderValue,
    'lambdaArnOverride' | 'agentCoreEndpointArnOverride' | undefined
  > = {
    lambda: 'lambdaArnOverride',
    agentcore: 'agentCoreEndpointArnOverride',
    'cloud-run': undefined,
    modal: undefined,
  };
  const replicaOverride = $derived(REPLICA_RESOURCE_OVERRIDE[provider]);

  /**
   * A replica is filled in only from a suggested resource, which needs the
   * provider's name for the replica region.
   */
  const canFillReplica = $derived(
    !!replicaOverride && !!replicaRegion?.providerRegion,
  );
  const highAvailability = $derived(replicaChoice ?? canFillReplica);
  const setHighAvailability = (value: boolean) => {
    replicaChoice = value;
  };
  /**
   * The provider's own section, when the region-shaped layout does not
   * describe it. It replaces the regions heading, the failover preview and
   * both region blocks, and with it there is no replica to configure.
   */
  const ProviderSection = $derived(COMPUTE_PROVIDERS[provider].section);
  const replicated = $derived(
    highAvailability && !!replicaRegion && !ProviderSection,
  );
  /**
   * A provider with its own section has no region toggles, so the primary
   * runs it even when its toggle was turned off under another provider.
   */
  const primaryRuns = $derived(runsInPrimary || !!ProviderSection);
  /** Where the section's group saves, and where its errors come back. */
  const sectionRegionId = $derived(
    sectionInReplica && !runsInPrimary ? replicaKey : primaryRegion.id,
  );
  const primaryLabel = $derived(primaryRegion.label ?? primaryRegion.id);
  /**
   * One region always runs Serverless Workers, so the toggle of the only one
   * running is disabled. With neither, the save would drop the compute.
   */
  const primaryIsLast = $derived(runsInPrimary && !replicated);
  const replicaIsLast = $derived(replicated && !runsInPrimary);

  /**
   * A regional resource name needs the provider's own name for the region,
   * which the consumer gives. A cluster or region id is not one: an ARN naming
   * "aws-us-east-1" is invalid. Without it, nothing is suggested.
   */
  const suggestFor = (arn: string): string =>
    replicaRegion?.providerRegion
      ? suggestRegionalArn(arn, replicaRegion.providerRegion)
      : '';

  const inheritsPrimary = $derived(!replica.customized && runsInPrimary);

  const replicaLambdaArn = $derived(
    followsPrimary
      ? primary.lambdaArn
      : (replica.lambdaArnOverride ?? suggestFor(primary.lambdaArn)),
  );
  const replicaAgentCoreArn = $derived(
    followsPrimary
      ? primary.agentCoreEndpointArn
      : (replica.agentCoreEndpointArnOverride ??
          suggestFor(primary.agentCoreEndpointArn)),
  );
  const replicaGcpRegion = $derived(
    followsPrimary ? primary.gcpRegion : replica.gcpRegion,
  );
  const replicaGcpWorkerPool = $derived(
    followsPrimary ? primary.gcpWorkerPool : replica.gcpWorkerPool,
  );

  /** The replica's first edit gives it its own group, starting from the primary's resource. */
  const stopFollowing = () => {
    if (!followsPrimary) return;
    replica.lambdaArnOverride = primary.lambdaArn;
    replica.agentCoreEndpointArnOverride = primary.agentCoreEndpointArn;
    replica.gcpRegion = primary.gcpRegion;
    replica.gcpWorkerPool = primary.gcpWorkerPool;
    followsPrimary = false;
  };

  const replicaResourceRegion = $derived(
    resourceRegion(provider, {
      lambdaArn: replicaLambdaArn,
      agentCoreEndpointArn: replicaAgentCoreArn,
      gcpRegion: replicaGcpRegion,
    }),
  );

  const replicaErrors = $derived<ComputeFieldErrors>(
    regionErrors[replicaKey] ?? {},
  );

  /** Where the primary's resource runs, for the same-region warning. */
  const primaryResourceRegion = $derived(resourceRegion(provider, primary));

  /**
   * Both resources in one region: a regional outage takes both down, so a
   * failover gains nothing. Allowed, because the platform does not require
   * otherwise, but worth saying.
   */
  const sameRegionWarning = $derived(
    replicated &&
      runsInPrimary &&
      primaryResourceRegion &&
      primaryResourceRegion === replicaResourceRegion
      ? translate('workers.replica-same-region', {
          region: primaryResourceRegion,
        })
      : undefined,
  );

  /**
   * The warning, once the ARN stops changing. Typing an ARN passes through
   * regions on the way, and a warning that comes and goes on each keystroke
   * moves the fields below it.
   */
  let shownSameRegionWarning = $state(untrack(() => sameRegionWarning));
  $effect(() => {
    const next = sameRegionWarning;
    if (next === untrack(() => shownSameRegionWarning)) return;
    const timer = setTimeout(() => (shownSameRegionWarning = next), 400);
    return () => clearTimeout(timer);
  });

  const suggestedReplicaResource: Record<ComputeProviderValue, string> =
    $derived({
      lambda: replicaLambdaArn,
      agentcore: replicaAgentCoreArn,
      'cloud-run': '',
      modal: '',
    });

  const isSuggested = $derived(
    !followsPrimary &&
      !!replicaOverride &&
      replica[replicaOverride] === undefined &&
      !!suggestedReplicaResource[provider],
  );

  const copyField = <K extends (typeof INHERITED_FIELDS)[number]>(
    from: Entry,
    to: Entry,
    field: K,
  ) => {
    to[field] = from[field];
  };

  /** Start the replica's own Access and Scaling from the primary's values. */
  const customize = () => {
    stopFollowing();
    if (!inheritsPrimary) return;
    INHERITED_FIELDS.forEach((field) => copyField(primary, replica, field));
    replica.customized = true;
  };

  /**
   * With no primary there is nothing to inherit, so the replica keeps the
   * primary's values as its own first. The replica then stays on, so a
   * provider change cannot leave neither region running.
   */
  const setRunsInPrimary = (value: boolean) => {
    if (!value) {
      customize();
      replicaChoice = true;
    }
    runsInPrimary = value;
  };

  let replicaSettings = $state<HTMLElement>();

  /**
   * Customize removes its own button, so focus moves to the first field it
   * reveals rather than falling to the page.
   */
  const customizeAndFocus = async () => {
    customize();
    await tick();
    replicaSettings
      ?.querySelector<HTMLElement>('input, select, textarea')
      ?.focus();
  };

  /**
   * The project is shared across regions, so an inheriting replica shows the
   * primary's. Editing it there starts the replica's own settings.
   */
  const replicaProject = $derived(
    inheritsPrimary ? primary.gcpProject : replica.gcpProject,
  );
  const setReplicaProject = (value: string) => {
    customize();
    replica.gcpProject = value;
  };

  // The replica edits the same fields as the primary, except for the three it
  // derives: its ARN is suggested from the primary's until someone types one,
  // and a write has to land on the override rather than the derived value.
  const replicaFieldValues = fieldValuesWith(replica, {
    lambdaArn: {
      get: () => replicaLambdaArn,
      set: (value) => (replica.lambdaArnOverride = value),
    },
    agentCoreEndpointArn: {
      get: () => replicaAgentCoreArn,
      set: (value) => (replica.agentCoreEndpointArnOverride = value),
    },
    gcpRegion: {
      get: () => replicaGcpRegion,
      set: (value) => (replica.gcpRegion = value),
    },
    gcpWorkerPool: {
      get: () => replicaGcpWorkerPool,
      set: (value) => (replica.gcpWorkerPool = value),
    },
    gcpProject: { get: () => replicaProject, set: setReplicaProject },
  });
  // Any edit of a replica field ends following, before the edit lands.
  const replicaValues = new Proxy(replicaFieldValues, {
    set: (target, key, value) => {
      stopFollowing();
      return Reflect.set(target, key, value);
    },
  });

  /** Suggested until the user edits it; previewSlot handles an empty value. */
  const replicaResourceState = $derived.by(
    (): 'set' | 'suggested' | 'inherited' => {
      if (followsPrimary) return 'inherited';
      return replicaOverride && replica[replicaOverride] === undefined
        ? 'suggested'
        : 'set';
    },
  );

  const replicaFields = $derived({
    ...replica,
    lambdaArn: replicaLambdaArn,
    agentCoreEndpointArn: replicaAgentCoreArn,
    gcpRegion: replicaGcpRegion,
    gcpWorkerPool: replicaGcpWorkerPool,
  });

  const previewRegions = $derived<PreviewRegion[]>([
    {
      ...regionPreview(primaryRegion, provider, primary),
      serverless: runsInPrimary,
    },
    ...(replicated && replicaRegion
      ? [
          {
            ...regionPreview(replicaRegion, provider, replicaFields),
            resource: previewSlot(
              resourceValue(provider, replicaFields),
              replicaResourceState,
            ),
            access: inheritsPrimary
              ? { value: '', state: 'inherited' as const }
              : regionPreview(replicaRegion, provider, replicaFields).access,
          },
        ]
      : []),
  ]);

  const shownRegions = $derived(
    replicated && replicaRegion
      ? [primaryRegion, replicaRegion]
      : [primaryRegion],
  );

  /**
   * What a region saves. An inheriting replica takes the primary's Access and
   * Scaling. Its resource stays its own, because the resource is regional.
   */
  const formValues = (
    settings: Entry,
    resource: Pick<
      Entry,
      'lambdaArn' | 'agentCoreEndpointArn' | 'gcpRegion' | 'gcpWorkerPool'
    >,
  ): ComputeFormValues => ({
    provider,
    lambdaArn: resource.lambdaArn,
    agentCoreEndpointArn: resource.agentCoreEndpointArn,
    gcpRegion: resource.gcpRegion,
    gcpWorkerPool: resource.gcpWorkerPool,
    iamRoleArn: settings.iamRoleArn,
    roleExternalId: settings.roleExternalId,
    gcpProject: settings.gcpProject,
    gcpServiceAccount: settings.gcpServiceAccount,
    // A Modal Function carries no region, so every region saves the same
    // coordinates.
    modalAppName: settings.modalAppName,
    modalFunctionName: settings.modalFunctionName,
    modalEnvironment: settings.modalEnvironment,
    modalWorkspaceId: settings.modalWorkspaceId,
    modalAppVersion: settings.modalAppVersion,
    minReplicas: settings.minReplicas,
    maxReplicas: settings.maxReplicas,
    initialReplicas: settings.initialReplicas,
    utilizationTarget: settings.utilizationTarget,
    scaleDownStabilization: settings.scaleDownStabilization,
    scaleUpCooloffMs: settings.scaleUpCooloffMs,
    scaleUpBacklogThreshold: settings.scaleUpBacklogThreshold,
    maxWorkerLifetimeMs: settings.maxWorkerLifetimeMs,
    metricsPollIntervalMs: settings.metricsPollIntervalMs,
  });

  const entries = $derived<RegionComputeValues[]>([
    ...(primaryRuns
      ? [
          {
            ...(ProviderSection && sectionRegionId === replicaKey
              ? {
                  regionId: replicaKey,
                  scoped: replicaGroup?.scoped ?? true,
                  name: replicaGroup?.name,
                }
              : {
                  regionId: primaryRegion.id,
                  scoped: primaryGroup?.scoped ?? false,
                  name: primaryGroup?.name,
                }),
            values: formValues(primary, primary),
          },
        ]
      : []),
    ...(ProviderSection && keepsSavedReplica
      ? [
          {
            regionId: replicaKey,
            values: formValues(replica, replica),
            scoped: replicaGroup?.scoped ?? true,
            name: replicaGroup?.name,
          },
        ]
      : []),
    ...(replicated
      ? [
          {
            regionId: replicaKey,
            values: formValues(inheritsPrimary ? primary : replica, {
              lambdaArn: replicaLambdaArn,
              agentCoreEndpointArn: replicaAgentCoreArn,
              gcpRegion: replicaGcpRegion,
              gcpWorkerPool: replicaGcpWorkerPool,
            }),
            // A replica on its own must name its region, or it would also run
            // in the primary.
            scoped: !runsInPrimary || (replicaGroup?.scoped ?? true),
            name: replicaGroup?.name,
          },
        ]
      : []),
  ]);

  const savedValues = $derived(
    replicaRegion && !ProviderSection
      ? highAvailabilityRegionValues(entries, {
          replicaRegionId: replicaKey,
          replicaOn: replicated,
          followsPrimary,
        })
      : entries,
  );

  $effect(() => {
    regionValues = savedValues;
  });
</script>

{#snippet providerFields()}
  <ComputeFields
    {provider}
    leadingDivider={false}
    idPrefix={primaryRegion.id}
    bind:values={primary}
    {credentials}
    errors={regionErrors[sectionRegionId]}
  />
{/snippet}

{#snippet serverError(regionId: string)}
  {#if regionServerErrors[regionId]}
    <Alert
      intent="error"
      title={translate('common.error-occurred')}
      class="mb-4"
    >
      {regionServerErrors[regionId]}
    </Alert>
  {/if}
{/snippet}

<div>
  <ComputeProviderPicker
    layout="summary"
    bind:provider
    providers={computeProviders}
  />

  <hr class="my-5 border-primary" />

  {#if ProviderSection}
    <ProviderSection
      region={primaryRegion}
      serverError={regionServerErrors[sectionRegionId] ?? sectionServerError}
      fields={providerFields}
    />
  {:else}
    <!-- Always present, so turning high availability on adds a region to the
  line rather than a heading to the page. -->
    <RegionsHeading regions={shownRegions} />
    <FailoverPreview
      {namespace}
      {provider}
      regions={previewRegions}
      {deploymentName}
      {buildId}
    />

    <div class="flex flex-col gap-4">
      <!-- With high availability on, the headers name the Namespace regions the
    worker controller runs in, which is what region_ids means and what the
    config saves. A resource's own region does not change them. -->
      <RegionBlock
        region={replicated ? primaryRegion : undefined}
        title={translate('workers.region-role-primary')}
        showRole
        bodyClass={runsInPrimary ? '' : 'py-3'}
      >
        {#snippet action()}
          {#if replicaRegion}
            <Tooltip
              text={translate('workers.region-compute-last')}
              hide={!primaryIsLast}
              bottomRight
              width={260}
            >
              <ToggleSwitch
                id="primary-compute"
                label={translate('workers.region-compute')}
                labelPosition="left"
                disabled={primaryIsLast}
                bind:checked={() => runsInPrimary, setRunsInPrimary}
              />
            </Tooltip>
          {/if}
        {/snippet}
        {#if runsInPrimary}
          <div
            class="flow-root"
            in:slide={motion('reveal')}
            out:slide={motion('conceal')}
          >
            {@render serverError(primaryRegion.id)}
            <!-- A new provider brings new labels (Function, Worker Pool). The fade
          shows the fields changed; a slide would move every field twice. -->
            {#key provider}
              <div in:fade={motion('swap')}>
                <ComputeFields
                  {provider}
                  {credentials}
                  leadingDivider={false}
                  idPrefix={primaryRegion.id}
                  bind:values={primary}
                  lambdaArnPlaceholder={lambdaArnPlaceholderFor(
                    primaryRegion.providerRegion,
                  )}
                  errors={regionErrors[primaryRegion.id]}
                />
              </div>
            {/key}
          </div>
        {:else}
          <p
            class="text-sm text-secondary"
            in:slide={motion('reveal')}
            out:slide={motion('conceal')}
          >
            {translate('workers.region-compute-off-primary', {
              region: primaryLabel,
              replica: replicaLabel,
            })}
          </p>
        {/if}
      </RegionBlock>

      {#if replicaRegion}
        <RegionBlock
          region={replicated ? replicaRegion : undefined}
          title={translate('workers.region-role-replica')}
          showRole
          roleTooltip={translate('workers.region-role-replica-tooltip', {
            region: replicaLabel,
          })}
          bodyClass={highAvailability ? '' : 'py-3'}
        >
          {#snippet action()}
            <Tooltip
              text={translate('workers.region-compute-last')}
              hide={!replicaIsLast}
              bottomRight
              width={260}
            >
              <ToggleSwitch
                id="replica-compute"
                label={translate('workers.region-compute')}
                labelPosition="left"
                disabled={replicaIsLast}
                bind:checked={() => highAvailability, setHighAvailability}
              />
            </Tooltip>
          {/snippet}
          <!-- Each branch grows down from the toggle, so nothing above it moves.
        flow-root keeps the children's margins inside the sliding box. -->
          {#if replicated}
            <div
              class="flow-root"
              in:slide={motion('reveal')}
              out:slide={motion('conceal')}
            >
              {#key provider}
                <div in:fade={motion('swap')}>
                  {@render serverError(replicaKey)}
                  <ComputeFields
                    {provider}
                    {credentials}
                    leadingDivider={false}
                    sections={['resource']}
                    idPrefix="replica"
                    bind:values={() => replicaValues, () => {}}
                    lambdaArnPlaceholder={lambdaArnPlaceholderFor(
                      replicaRegion?.providerRegion,
                    )}
                    errors={replicaErrors}
                  />
                  <!-- Mounted while the replica shows, so a screen reader announces
          the warning when it appears. -->
                  <div aria-live="polite">
                    {#if shownSameRegionWarning}
                      <div
                        class="pt-3"
                        in:slide={motion('reveal')}
                        out:slide={motion('conceal')}
                      >
                        <Alert
                          intent="warning"
                          title={shownSameRegionWarning}
                        />
                      </div>
                    {/if}
                  </div>
                  {#if followsPrimary}
                    <p
                      class="mt-2 text-xs text-secondary"
                      in:fade={motion('swap')}
                    >
                      {translate('workers.region-follows-primary')}
                    </p>
                  {:else if isSuggested}
                    <p
                      class="mt-2 text-xs text-secondary"
                      in:fade={motion('swap')}
                    >
                      {translate('workers.region-arn-suggested-from-primary')}
                      <span class="font-medium text-primary"
                        >{replicaLabel}</span
                      >.
                    </p>
                  {/if}
                  {#if inheritsPrimary}
                    <hr class="my-5 border-primary" />
                    <div class="flex flex-col items-start gap-3">
                      <p class="text-sm text-secondary">
                        {translate('workers.region-inherits-primary')}
                        {translate('workers.region-the-primary')}
                      </p>
                      <Button
                        variant="tertiary"
                        size="sm"
                        onclick={customizeAndFocus}
                      >
                        {translate('workers.region-customize')}
                      </Button>
                    </div>
                  {:else}
                    <div
                      class="flow-root"
                      bind:this={replicaSettings}
                      in:slide={motion('reveal')}
                    >
                      <ComputeFields
                        {provider}
                        {credentials}
                        sections={['access', 'scaling']}
                        idPrefix="replica"
                        bind:values={() => replicaValues, () => {}}
                        errors={replicaErrors}
                      />
                    </div>
                  {/if}
                </div>
              {/key}
            </div>
          {:else}
            <p
              class="text-sm text-secondary"
              in:slide={motion('reveal')}
              out:slide={motion('conceal')}
            >
              {translate('workers.region-compute-off-replica', {
                region: replicaLabel,
              })}
            </p>
          {/if}
        </RegionBlock>
      {/if}
    </div>
  {/if}
</div>
