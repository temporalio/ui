<script lang="ts">
  import { page } from '$app/state';

  import Tooltip from '$lib/holocene/tooltip.svelte';
  import { translate } from '$lib/i18n/translate';
  import { IconFilter, IconInfo } from '$lib/io/icon';
  import { isWorkflowOpen } from '$lib/models/workflow-status';
  import type { EventBufferView } from '$lib/services/grouped-event-buffer.svelte';
  import { isCloud } from '$lib/stores/advanced-visibility';
  import { workflowRun } from '$lib/stores/workflow-run';
  import type { WorkflowExecution } from '$lib/types/workflows';
  import { formatBytes } from '$lib/utilities/format-bytes';
  import {
    formatDistanceAbbreviated,
    formatDuration,
  } from '$lib/utilities/format-time';
  import { getBuildIdFromVersion } from '$lib/utilities/get-deployment-build-id';
  import { getWorkerDeploymentName } from '$lib/utilities/get-worker-deployment-name';
  import { latestRunOfThisChain } from '$lib/utilities/get-workflow-relationships';
  import {
    routeForSchedule,
    routeForWorkerDeployment,
    routeForWorkflow,
    routeForWorkflowsWithQuery,
  } from '$lib/utilities/route-for';
  import { getWorkflowLatestTime } from '$lib/utilities/workflow-time-skipping';

  import {
    DetailList,
    DetailListColumn,
    DetailListLabel,
    DetailListLinkValue,
    DetailListTextValue,
    DetailListValue,
  } from '../detail-list';
  import DetailListTimestampValue from '../detail-list/detail-list-timestamp-value.svelte';

  import FairnessKey from './fairness-key.svelte';
  import SdkLogo from './sdk-logo.svelte';

  interface Props {
    workflow: WorkflowExecution;
    history: EventBufferView;
    firstRunId?: string;
    next?: string;
  }

  let { workflow, history, firstRunId, next }: Props = $props();

  const parent = $derived(workflow?.parent);
  const scheduleId = $derived(
    workflow?.searchAttributes?.indexedFields?.['TemporalScheduledById'],
  );
  const { namespace } = $derived(page.params);
  const elapsedTime = $derived(
    formatDistanceAbbreviated({
      start: workflow?.startTime,
      end: getWorkflowLatestTime(workflow),
      includeMilliseconds: true,
    }),
  );
  const deployment = $derived(
    getWorkerDeploymentName($workflowRun?.workers, workflow),
  );
  const deploymentVersion = $derived(
    workflow?.searchAttributes?.indexedFields?.[
      'TemporalWorkerDeploymentVersion'
    ],
  );

  const versioningBuildId = $derived(
    workflow?.searchAttributes?.indexedFields?.['TemporalWorkerBuildId'] ||
      getBuildIdFromVersion(deploymentVersion),
  );

  const versioningBehavior = $derived(
    workflow?.searchAttributes?.indexedFields?.[
      'TemporalWorkflowVersioningBehavior'
    ],
  );

  const historySizeFormatted = $derived(
    workflow?.historySizeBytes
      ? formatBytes(parseInt(workflow.historySizeBytes, 10))
      : '',
  );
  let totalActions = $derived(
    history.events
      .reduce((acc, event) => (event?.billableActions ?? 0) + acc, 0)
      .toString(),
  );

  const { sdk, version: sdkVersion } = $derived(history.sdkInfo);

  const latestRun = $derived(
    latestRunOfThisChain({
      runId: workflow.runId,
      firstRunId,
      nextRunId: next,
      isOpen: isWorkflowOpen(workflow),
      currentRun: $workflowRun.currentRun,
    }),
  );
  const latestRunId = $derived(
    latestRun.kind === 'run' ? latestRun.runId : undefined,
  );
</script>

<DetailList aria-label="workflow details" rowCount={5}>
  <DetailListLabel>{translate('common.start')}</DetailListLabel>
  <DetailListTimestampValue timestamp={workflow?.startTime} />

  {#if workflow?.startDelay}
    <DetailListLabel>{translate('workflows.execution-start')}</DetailListLabel>
    <DetailListTimestampValue timestamp={workflow?.executionTime} />
  {/if}

  <DetailListLabel>{translate('common.end')}</DetailListLabel>
  <DetailListTimestampValue timestamp={workflow?.endTime} fallback="-" />

  <DetailListLabel>
    {translate('common.duration')}
  </DetailListLabel>
  <DetailListTextValue text={elapsedTime} />

  {#if workflow?.workflowExecutionTimeout && workflow?.workflowExecutionTimeout.toString() !== '0s'}
    <DetailListLabel>{translate('workflows.workflow-timeout')}</DetailListLabel>
    <DetailListTextValue
      text={formatDuration(workflow.workflowExecutionTimeout)}
      tooltipText={formatDuration(workflow.workflowExecutionTimeout)}
    />
  {/if}

  <DetailListColumn>
    <DetailListLabel>{translate('common.run-id')}</DetailListLabel>
    <DetailListTextValue
      copyable
      copyableText={workflow?.runId}
      text={workflow?.runId}
    />

    <DetailListLabel>{translate('common.workflow-type')}</DetailListLabel>
    <DetailListLinkValue
      copyable
      copyableText={workflow?.name}
      text={workflow?.name}
      href={routeForWorkflowsWithQuery({
        namespace,
        query: `WorkflowType="${workflow?.name}"`,
      }) ?? ''}
      Icon={IconFilter}
    />

    {#if workflow?.taskQueue}
      <DetailListLabel>{translate('common.task-queue')}</DetailListLabel>
      <DetailListLinkValue
        copyable
        copyableText={workflow.taskQueue}
        text={workflow.taskQueue}
        href={routeForWorkflowsWithQuery({
          namespace,
          query: `TaskQueue="${workflow.taskQueue}"`,
        }) ?? ''}
        Icon={IconFilter}
      />
    {/if}

    {#if workflow?.priority}
      {@const { priorityKey, fairnessKey } = workflow.priority}
      {#if priorityKey}
        <DetailListLabel>{translate('workflows.priority')}</DetailListLabel>
        <DetailListTextValue text={String(priorityKey)} />
      {/if}
      {#if fairnessKey}
        <DetailListLabel>{translate('workflows.fairness')}</DetailListLabel>
        <DetailListValue><FairnessKey {fairnessKey} /></DetailListValue>
      {/if}
    {/if}
  </DetailListColumn>

  {#if deployment}
    <DetailListColumn>
      <DetailListLabel>{translate('deployments.deployment')}</DetailListLabel>
      <DetailListLinkValue
        copyable
        copyableText={deployment}
        text={deployment}
        href={routeForWorkerDeployment({
          namespace,
          deployment,
        })}
      />

      {#if versioningBuildId}
        <DetailListLabel>
          {translate('deployments.build-id')}
        </DetailListLabel>
        <DetailListLinkValue
          copyable
          copyableText={versioningBuildId}
          text={versioningBuildId}
          href={deploymentVersion
            ? (routeForWorkflowsWithQuery({
                namespace,
                query: `TemporalWorkerDeploymentVersion="${deploymentVersion}"`,
              }) ?? '')
            : ''}
          Icon={deploymentVersion ? IconFilter : undefined}
        />
      {/if}

      {#if versioningBehavior}
        <DetailListLabel>
          {translate('deployments.versioning-behavior')}
        </DetailListLabel>
        <DetailListLinkValue
          copyable
          copyableText={versioningBehavior}
          text={versioningBehavior}
          href={routeForWorkflowsWithQuery({
            namespace,
            query: `TemporalWorkflowVersioningBehavior="${versioningBehavior}"`,
          }) ?? ''}
          Icon={IconFilter}
        />
      {/if}
    </DetailListColumn>
  {/if}

  <DetailListColumn>
    {#if scheduleId}
      <DetailListLabel>{translate('workflows.scheduled-by')}</DetailListLabel>
      <DetailListLinkValue
        text={scheduleId}
        href={routeForSchedule({
          namespace,
          scheduleId,
        })}
      />
    {/if}
    {#if parent?.workflowId && parent?.runId}
      <DetailListLabel>{translate('workflows.parent-workflow')}</DetailListLabel
      >
      <DetailListLinkValue
        text={parent.workflowId}
        href={routeForWorkflow({
          namespace,
          workflow: parent.workflowId,
          run: parent.runId,
        })}
      />
    {/if}
    {#if latestRunId}
      <DetailListLabel
        >{translate('workflows.latest-execution')}</DetailListLabel
      >
      <DetailListLinkValue
        text={latestRunId}
        href={routeForWorkflow({
          namespace,
          workflow: workflow?.id,
          run: latestRunId,
        })}
      />
    {/if}
  </DetailListColumn>

  <DetailListColumn>
    <DetailListLabel>{translate('common.history-size')}</DetailListLabel>
    <DetailListTextValue
      tooltipText={workflow.externalPayloadCount
        ? translate('workflows.external-payload-tooltip')
        : ''}
      Icon={workflow.externalPayloadCount ? IconInfo : undefined}
      iconPosition="trailing"
      text={historySizeFormatted}
    />
    {#if workflow.externalPayloadCount}
      <DetailListLabel
        >{translate('workflows.external-payload-size')}</DetailListLabel
      >
      <DetailListTextValue
        text={formatBytes(
          parseInt(workflow.externalPayloadSizeBytes ?? '', 10),
        )}
      />
      <DetailListLabel
        >{translate('workflows.external-payload-count')}</DetailListLabel
      >
      <DetailListTextValue text={workflow.externalPayloadCount} />
    {/if}

    {#if !$isCloud}
      <DetailListLabel
        >{translate('workflows.state-transitions')}</DetailListLabel
      >
      <DetailListTextValue text={workflow?.stateTransitionCount} />
    {:else}
      <Tooltip
        bottomLeft
        text={translate('workflows.billable-actions-disclaimer')}
        width={240}
        class="col-[1]"
      >
        <DetailListLabel
          href="https://docs.temporal.io/cloud/actions#actions-in-workflows"
        >
          {translate('workflows.billable-actions')}
        </DetailListLabel>
      </Tooltip>
      <DetailListTextValue text={totalActions} />
    {/if}

    {#if sdk && sdkVersion}
      <DetailListLabel>{translate('workflows.sdk')}</DetailListLabel>
      <DetailListValue>
        <SdkLogo {sdk} version={sdkVersion} />
      </DetailListValue>
    {/if}
  </DetailListColumn>
</DetailList>
