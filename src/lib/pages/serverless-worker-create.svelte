<script lang="ts">
  import {
    type ComputeProviderTemplateMap,
    type ComputeProviderValue,
  } from '$lib/components/workers/serverless-worker-form/compute-providers';
  import { computeRegionsFor } from '$lib/components/workers/serverless-worker-form/multi-region';
  import ServerlessWorkerCreateForm from '$lib/components/workers/serverless-worker-form/serverless-worker-create-form.svelte';
  import {
    buildComputeConfigForRegions,
    buildComputeConfigFromForm,
    type CreateDeploymentFormData,
    getInitialComputeProvider,
    type RegionComputeValues,
  } from '$lib/components/workers/serverless-worker-form/shared';
  import Alert from '$lib/holocene/alert.svelte';
  import { translate } from '$lib/i18n/translate';
  import {
    createWorkerDeployment,
    createWorkerDeploymentVersion,
    deleteWorkerDeployment,
    deleteWorkerDeploymentVersion,
    setCurrentDeploymentVersion,
    validateWorkerDeploymentVersionComputeConfig,
  } from '$lib/services/deployments-service';
  import type { ComputeConfig } from '$lib/types/deployments';
  import {
    type ComputeProviderConfig,
    configuredRegions,
    credentialOverrides,
    deployRegionsFor,
  } from '$lib/utilities/compute-provider-config';
  import { routeForWorkers } from '$lib/utilities/route-for';

  interface Props {
    namespace: string;
    onSuccess: () => void;
    templates?: ComputeProviderTemplateMap;
    /**
     * The providers this Namespace may use and the regions it lives in. Two
     * or more regions turn on high availability.
     */
    providerConfig?: ComputeProviderConfig;
  }

  interface SubmitFieldErrors {
    lambdaArn?: string[];
    iamRoleArn?: string[];
  }

  let { namespace, onSuccess, templates, providerConfig }: Props = $props();

  const computeProviders = $derived(providerConfig?.providers);
  const gcpRegions = $derived(deployRegionsFor(providerConfig, 'cloud-run'));
  const credentials = $derived(credentialOverrides(providerConfig));
  const namespaceRegions = $derived(configuredRegions(providerConfig));

  const initialProvider = $derived(
    getInitialComputeProvider({ providers: computeProviders }),
  );

  async function rollbackDeployment(
    deploymentName: string,
    conflictToken: string | undefined,
  ): Promise<boolean> {
    let failed = false;
    await deleteWorkerDeployment(
      { namespace, deploymentName, conflictToken },
      () => {
        failed = true;
      },
    );
    return !failed;
  }

  async function rollbackAll(
    deploymentName: string,
    buildId: string,
    conflictToken: string | undefined,
  ): Promise<boolean> {
    let failed = false;
    await deleteWorkerDeploymentVersion(
      { namespace, deploymentName, buildId },
      () => {
        failed = true;
      },
    );
    if (failed) return false;
    return rollbackDeployment(deploymentName, conflictToken);
  }

  async function handleCreate(
    data: CreateDeploymentFormData,
    regionValues?: RegionComputeValues[],
  ): Promise<SubmitFieldErrors | void> {
    let deploymentError: string | undefined;
    const deployment = await createWorkerDeployment(
      { namespace, deploymentName: data.name },
      (err) => {
        deploymentError =
          err.body?.message ||
          err.statusText ||
          translate('deployments.failed-to-create-deployment');
      },
    );
    if (deploymentError) throw new Error(deploymentError);

    const computeConfig = regionValues
      ? buildComputeConfigForRegions(regionValues)
      : buildComputeConfigFromForm(data);

    let versionError: string | undefined;
    await createWorkerDeploymentVersion(
      {
        namespace,
        deploymentVersion: { deploymentName: data.name, buildId: data.buildId },
        computeConfig,
      },
      (err) => {
        versionError =
          err.body?.message ||
          err.statusText ||
          translate('deployments.failed-to-create-version');
      },
    );
    if (versionError) {
      const cleaned = await rollbackDeployment(
        data.name,
        deployment.conflictToken,
      );
      throw new Error(
        cleaned
          ? versionError
          : translate('deployments.failed-to-create-version-rollback-failed'),
      );
    }

    let validateError: string | undefined;
    const validation = await validateWorkerDeploymentVersionComputeConfig(
      {
        namespace,
        deploymentName: data.name,
        buildId: data.buildId,
        computeConfig,
      },
      (err) => {
        if (err.status === 501) return;
        validateError =
          err.body?.message ||
          err.statusText ||
          translate('deployments.failed-to-validate-compute-config');
      },
    );

    if (!validateError && (!validation || validation.valid !== false)) {
      let setCurrentError: string | undefined;
      await setCurrentDeploymentVersion(
        { namespace, deploymentName: data.name, buildId: data.buildId },
        (err) => {
          setCurrentError =
            err.body?.message ||
            err.statusText ||
            translate('deployments.failed-to-set-current-version');
        },
      );
      if (!setCurrentError) return;

      const cleaned = await rollbackAll(
        data.name,
        data.buildId,
        deployment.conflictToken,
      );
      throw new Error(
        cleaned
          ? setCurrentError
          : translate(
              'deployments.failed-to-set-current-version-cleanup-failed',
            ),
      );
    }

    const message =
      validation?.message ??
      validateError ??
      translate('deployments.invalid-compute-configuration');

    const cleaned = await rollbackAll(
      data.name,
      data.buildId,
      deployment.conflictToken,
    );
    if (!cleaned)
      throw new Error(
        translate('deployments.validation-failed-cleanup-failed'),
      );

    if (data.provider === 'lambda') {
      const lower = message.toLowerCase();
      if (lower.includes('lambda')) return { lambdaArn: [message] };
      if (lower.includes('iam') || lower.includes('role'))
        return { iamRoleArn: [message] };
    }
    throw new Error(message);
  }
</script>

{#if initialProvider}
  <ServerlessWorkerCreateForm
    cancelHref={routeForWorkers({ namespace })}
    {onSuccess}
    onSubmit={handleCreate}
    {templates}
    {computeProviders}
    {initialProvider}
    {gcpRegions}
    {credentials}
    regions={computeRegionsFor(namespaceRegions, initialProvider)}
    {namespace}
  />
{:else}
  <Alert intent="error" title={translate('common.error-occurred')}>
    {translate('workers.provider-none-available')}
  </Alert>
{/if}
