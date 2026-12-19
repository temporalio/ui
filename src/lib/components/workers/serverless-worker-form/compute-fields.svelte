<script lang="ts">
  import Button from '$lib/holocene/button.svelte';
  import DurationInput, {
    getFirstWholeNumberUnit,
  } from '$lib/holocene/duration-input/duration-input.svelte';
  import Input from '$lib/holocene/input/input.svelte';
  import { translate } from '$lib/i18n/translate';

  import {
    COMPUTE_PROVIDERS,
    type ComputeProviderTemplates,
    type ComputeProviderValue,
    defaultComputeProviderTemplates,
    TERRAFORM_MODULES,
  } from './compute-providers';
  import type { ComputeSection } from './fields/types';
  import { GCP_REGIONS } from './gcp-regions';
  import {
    type ComputeFieldValues,
    scaleDownStabilizationUnits,
  } from './shared';

  interface Props {
    provider: ComputeProviderValue;
    values: ComputeFieldValues;
    gcpRegions?: string[];
    /**
     * Credential components supplied by the consumer, keyed by provider. One
     * here takes the place of that provider's own Access section.
     */
    credentials?: Partial<Record<ComputeProviderValue, ComputeSection>>;
    /**
     * The templates offered per provider. Defaults to the ones bundled here,
     * which is what a self-hosted deployment wants. A consumer overrides them
     * by passing a full map: it is exhaustive over ComputeProviderValue, so
     * adding a provider fails the consumer's type check until it supplies
     * templates for it.
     */
    templates?: Record<
      ComputeProviderValue,
      ComputeProviderTemplates | undefined
    >;
    lambdaArnPlaceholder?: string;
    leadingDivider?: boolean;
    sections?: ('resource' | 'access' | 'scaling')[];
    /** Prefixes field ids so the fields can render more than once on a page. */
    idPrefix?: string;
    errors?: {
      lambdaArn?: string[];
      agentCoreEndpointArn?: string[];
      iamRoleArn?: string[];
      roleExternalId?: string[];
      gcpProject?: string[];
      gcpRegion?: string[];
      gcpWorkerPool?: string[];
      gcpServiceAccount?: string[];
      modalAppName?: string[];
      modalFunctionName?: string[];
      modalEnvironment?: string[];
      modalWorkspaceId?: string[];
      modalAppVersion?: string[];
      minReplicas?: string[];
      maxReplicas?: string[];
      initialReplicas?: string[];
      utilizationTarget?: string[];
      scaleDownStabilization?: string[];
      scaleUpCooloffMs?: string[];
      scaleUpBacklogThreshold?: string[];
      maxWorkerLifetimeMs?: string[];
      metricsPollIntervalMs?: string[];
    };
  }

  let {
    provider,
    values = $bindable(),
    gcpRegions = [...GCP_REGIONS],
    credentials,
    templates = defaultComputeProviderTemplates,
    lambdaArnPlaceholder = translate('workers.lambda-arn-placeholder'),
    leadingDivider = true,
    sections = ['resource', 'access', 'scaling'],
    idPrefix = '',
    errors = {},
  }: Props = $props();

  const fieldId = (base: string): string =>
    idPrefix ? `${idPrefix}-${base}` : base;

  const definition = $derived(COMPUTE_PROVIDERS[provider]);
  const ResourceFields = $derived(definition.fields.resource);
  // A consumer's component wins over the provider's own. Temporal Cloud swaps
  // Modal's credential fields for its own; a self-hosted install passes none
  // and gets what the provider declares. Absent for a provider that collects
  // no credentials, and the Access heading and dividers go with it.
  const AccessFields = $derived(
    credentials?.[provider] ?? definition.fields.access,
  );
  const hasAccessFields = $derived(!!AccessFields);

  const providerTemplates = $derived(templates[provider]);
  const terraformModuleHref = $derived(
    definition.terraformModuleHref || TERRAFORM_MODULES,
  );

  let showScaling = $state(false);
</script>

{#if leadingDivider}
  <hr class="my-5 border-primary" />
{/if}

{#if sections.includes('resource')}
  <h2 class="text-base font-medium">
    {translate('workers.resource-section')}
  </h2>
  <p class="mb-4 text-sm text-secondary">
    {translate('workers.resource-section-description')}
  </p>

  <ResourceFields
    bind:values
    {errors}
    {fieldId}
    {provider}
    resourcePlaceholder={lambdaArnPlaceholder}
    deployRegions={gcpRegions}
  />
{/if}

{#if sections.includes('resource') && sections.includes('access') && hasAccessFields}
  <hr class="my-5 border-primary" />
{/if}

{#if sections.includes('access') && hasAccessFields}
  <h2 class="text-base font-medium">
    {translate('workers.access-section')}
  </h2>
  <p class="mb-4 text-sm text-secondary">
    {translate('workers.access-section-description')}
  </p>

  <AccessFields
    bind:values
    {errors}
    {fieldId}
    {provider}
    templates={providerTemplates}
    {terraformModuleHref}
  />
{/if}

{#if (sections.includes('resource') || (sections.includes('access') && hasAccessFields)) && sections.includes('scaling')}
  <hr class="my-5 border-primary" />
{/if}

{#if sections.includes('scaling')}
  <div class="flex flex-wrap items-center justify-between gap-4">
    <div>
      <h2 class="text-base font-medium">
        {translate('workers.scaling-lifecycle-section')}
      </h2>
      <p class="text-sm text-secondary">
        {translate('workers.scaling-lifecycle-description')}
      </p>
    </div>
    <Button
      variant="tertiary"
      size="sm"
      type="button"
      onclick={() => (showScaling = !showScaling)}
    >
      {showScaling
        ? translate('workers.hide-defaults')
        : translate('workers.show-defaults')}
    </Button>
  </div>
  {#if showScaling && definition.scaling === 'invoke'}
    <div class="mt-4 flex flex-col gap-4">
      <Input
        value={values.scaleUpCooloffMs !== undefined
          ? String(values.scaleUpCooloffMs)
          : ''}
        onchange={(e) => {
          const val = (e.target as HTMLInputElement).value;
          values.scaleUpCooloffMs = val === '' ? undefined : Number(val);
        }}
        id={fieldId('scaleUpCooloffMs')}
        name={fieldId('scaleUpCooloffMs')}
        label={translate('workers.scale-up-cooloff-ms-label')}
        hintText={errors.scaleUpCooloffMs?.[0] ||
          translate('workers.scale-up-cooloff-ms-hint')}
        error={!!errors.scaleUpCooloffMs?.[0]}
        placeholder="100"
      />
      <Input
        value={values.scaleUpBacklogThreshold !== undefined
          ? String(values.scaleUpBacklogThreshold)
          : ''}
        onchange={(e) => {
          const val = (e.target as HTMLInputElement).value;
          values.scaleUpBacklogThreshold = val === '' ? undefined : Number(val);
        }}
        id={fieldId('scaleUpBacklogThreshold')}
        name={fieldId('scaleUpBacklogThreshold')}
        label={translate('workers.scale-up-backlog-threshold-label')}
        hintText={errors.scaleUpBacklogThreshold?.[0] ||
          translate('workers.scale-up-backlog-threshold-hint')}
        error={!!errors.scaleUpBacklogThreshold?.[0]}
        placeholder="0"
      />
      <Input
        value={values.maxWorkerLifetimeMs !== undefined
          ? String(values.maxWorkerLifetimeMs)
          : ''}
        onchange={(e) => {
          const val = (e.target as HTMLInputElement).value;
          values.maxWorkerLifetimeMs = val === '' ? undefined : Number(val);
        }}
        id={fieldId('maxWorkerLifetimeMs')}
        name={fieldId('maxWorkerLifetimeMs')}
        label={translate('workers.max-worker-lifetime-ms-label')}
        hintText={errors.maxWorkerLifetimeMs?.[0] ||
          translate('workers.max-worker-lifetime-ms-hint')}
        error={!!errors.maxWorkerLifetimeMs?.[0]}
        placeholder="600000"
      />
      <Input
        value={values.metricsPollIntervalMs !== undefined
          ? String(values.metricsPollIntervalMs)
          : ''}
        onchange={(e) => {
          const val = (e.target as HTMLInputElement).value;
          values.metricsPollIntervalMs = val === '' ? undefined : Number(val);
        }}
        id={fieldId('metricsPollIntervalMs')}
        name={fieldId('metricsPollIntervalMs')}
        label={translate('workers.metrics-poll-interval-ms-label')}
        hintText={errors.metricsPollIntervalMs?.[0] ||
          translate('workers.metrics-poll-interval-ms-hint')}
        error={!!errors.metricsPollIntervalMs?.[0]}
        placeholder="60000"
      />
    </div>
  {:else if showScaling && definition.scaling === 'replicas'}
    <div class="mt-4 flex flex-col gap-4">
      <Input
        value={String(values.minReplicas)}
        onchange={(e) => {
          values.minReplicas = Number((e.target as HTMLInputElement).value);
        }}
        id={fieldId('minReplicas')}
        name={fieldId('minReplicas')}
        type="number"
        min={0}
        max={2_147_483_647}
        step={1}
        label={translate('workers.min-replicas-label')}
        hintText={errors.minReplicas?.[0] ||
          translate('workers.min-replicas-hint')}
        error={!!errors.minReplicas?.[0]}
        required
      />
      <Input
        value={String(values.maxReplicas)}
        onchange={(e) => {
          values.maxReplicas = Number((e.target as HTMLInputElement).value);
        }}
        id={fieldId('maxReplicas')}
        name={fieldId('maxReplicas')}
        type="number"
        min={1}
        max={2_147_483_647}
        step={1}
        label={translate('workers.max-replicas-label')}
        hintText={errors.maxReplicas?.[0] ||
          translate('workers.max-replicas-hint')}
        error={!!errors.maxReplicas?.[0]}
        required
      />
      <Input
        value={String(values.initialReplicas)}
        onchange={(e) => {
          values.initialReplicas = Number((e.target as HTMLInputElement).value);
        }}
        id={fieldId('initialReplicas')}
        name={fieldId('initialReplicas')}
        type="number"
        min={0}
        max={2_147_483_647}
        step={1}
        label={translate('workers.initial-replicas-label')}
        hintText={errors.initialReplicas?.[0] ||
          translate('workers.initial-replicas-hint')}
        error={!!errors.initialReplicas?.[0]}
        required
      />
      <Input
        value={String(values.utilizationTarget)}
        onchange={(e) => {
          values.utilizationTarget = Number(
            (e.target as HTMLInputElement).value,
          );
        }}
        id={fieldId('utilizationTarget')}
        name={fieldId('utilizationTarget')}
        type="number"
        min={0}
        max={1}
        step="any"
        label={translate('workers.utilization-target-label')}
        hintText={errors.utilizationTarget?.[0] ||
          translate('workers.utilization-target-hint')}
        error={!!errors.utilizationTarget?.[0]}
        required
      />
      <DurationInput
        bind:value={values.scaleDownStabilization}
        id={fieldId('scaleDownStabilization')}
        name={fieldId('scaleDownStabilization')}
        inputmode="numeric"
        min={0}
        units={scaleDownStabilizationUnits}
        initialUnit={getFirstWholeNumberUnit(
          values.scaleDownStabilization,
          scaleDownStabilizationUnits,
          'second(s)',
        )}
        label={translate('workers.scale-down-stabilization-label')}
        hintText={errors.scaleDownStabilization?.[0] ||
          translate('workers.scale-down-stabilization-hint')}
        error={!!errors.scaleDownStabilization?.[0]}
        required
      />
    </div>
  {/if}
{/if}
