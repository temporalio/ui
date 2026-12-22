<script lang="ts">
  import { MediaQuery } from 'svelte/reactivity';
  import { fly } from 'svelte/transition';

  import type { Snippet } from 'svelte';

  import { page } from '$app/state';

  import CodecServerErrorBanner from '$lib/components/codec-server-error-banner.svelte';
  import { DetailListTimestampValue } from '$lib/components/detail-list';
  import DetailListLabel from '$lib/components/detail-list/detail-list-label.svelte';
  import DetailListValue from '$lib/components/detail-list/detail-list-value.svelte';
  import DetailList from '$lib/components/detail-list/detail-list.svelte';
  import ExtensionSlot from '$lib/components/extensions/extension-slot.svelte';
  import WorkflowDetails from '$lib/components/lines-and-dots/workflow-details.svelte';
  import NoWorkersPollingAlert from '$lib/components/workers/no-workers-polling-alert.svelte';
  import CallbackBanner from '$lib/components/workflow/callback-banner.svelte';
  import WorkflowStatusBadge from '$lib/components/workflow/workflow-status-badge.svelte';
  import WorkflowActions from '$lib/components/workflow-actions.svelte';
  import Alert from '$lib/holocene/alert.svelte';
  import Copyable from '$lib/holocene/copyable/index.svelte';
  import Link from '$lib/holocene/link.svelte';
  import TabList from '$lib/holocene/tab/tab-list.svelte';
  import Tab from '$lib/holocene/tab/tab.svelte';
  import Tabs from '$lib/holocene/tab/tabs.svelte';
  import { translate } from '$lib/i18n/translate';
  import { Badge } from '$lib/io/badge';
  import { BadgeCount } from '$lib/io/badge-count';
  import { IconCanceled, IconChevronLeft, IconInfo } from '$lib/io/icon';
  import {
    getInboundLinkForEvent,
    getInboundNexusLinkEvents,
  } from '$lib/runes/inbound-nexus-links.svelte';
  import type { EventBufferView } from '$lib/services/grouped-event-buffer.svelte';
  import { workflowViewPreference } from '$lib/stores/event-view';
  import { pauseLiveUpdates } from '$lib/stores/events';
  import { resetWorkflows } from '$lib/stores/reset-workflows';
  import { workflowRun } from '$lib/stores/workflow-run';
  import { workflowsSearchParams } from '$lib/stores/workflows';
  import type { EventLink } from '$lib/types';
  import { isCancelInProgress } from '$lib/utilities/cancel-in-progress';
  import { isWorkflowDelayed } from '$lib/utilities/delayed-workflows';
  import { getSharedFilterParams } from '$lib/utilities/event-filter-params';
  import { getWorkerDeploymentName } from '$lib/utilities/get-worker-deployment-name';
  import { getWorkflowRelationships } from '$lib/utilities/get-workflow-relationships';
  import { isRunningWithNoWorkers } from '$lib/utilities/is-running-with-no-workers';
  import { outboundLinkRows } from '$lib/utilities/outbound-link-row';
  import { pathMatches } from '$lib/utilities/path-matches';
  import {
    routeForCallStack,
    routeForEventHistory,
    routeForNexusLinks,
    routeForPendingActivities,
    routeForRelationships,
    routeForTimeline,
    routeForUserMetadata,
    routeForWorkflow,
    routeForWorkflowMemo,
    routeForWorkflowQuery,
    routeForWorkflows,
    routeForWorkflowSearchAttributes,
    routeForWorkflowWorkers,
  } from '$lib/utilities/route-for';
  import { isWorkflowTaskFailure } from '$lib/utilities/workflow-task-failures';
  import { isWorkflowTimeSkippingEnabled } from '$lib/utilities/workflow-time-skipping';

  const {
    namespace,
    workflow: workflowId,
    run: runId,
    id: eventId,
  } = $derived(page.params);

  interface Props {
    history: EventBufferView;
    headerSnippet?: Snippet;
    refreshFailed?: boolean;
  }

  let { history, headerSnippet, refreshFailed = false }: Props = $props();

  const xl = new MediaQuery('min-width:1280px');

  const { workflow, workers, workerCount } = $derived($workflowRun);
  const runningWithNoWorkers = $derived(isRunningWithNoWorkers($workflowRun));
  const refreshesAutomatically = $derived(
    !$pauseLiveUpdates && Boolean(workflow?.isRunning),
  );
  const workerDeployment = $derived(getWorkerDeploymentName(workers, workflow));
  const routeParameters = $derived({
    namespace,
    workflow: workflowId,
    run: runId,
  });

  const activitiesCanceled = $derived(
    Boolean(
      workflow?.status &&
      ['Terminated', 'TimedOut', 'Canceled'].includes(workflow.status),
    ),
  );
  const cancelInProgress = $derived(
    Boolean(
      workflow?.status && isCancelInProgress(workflow.status, history.events),
    ),
  );
  const isPaused = $derived(workflow?.isPaused);
  const resetRunId = $derived(
    workflow
      ? workflow.workflowExtendedInfo?.resetRunId ||
          $resetWorkflows[workflow.runId]
      : undefined,
  );
  const workflowHasBeenReset = $derived(!!resetRunId);
  const workflowRelationships = $derived(
    getWorkflowRelationships(workflow, history.events, page.data.namespace),
  );
  const workflowsHref = $derived(
    `${routeForWorkflows({
      namespace,
    })}?${$workflowsSearchParams}`,
  );
  const outboundLinks = $derived(
    outboundLinkRows(history.events, routeParameters).length,
  );
  const inboundLinkEvents = $derived(getInboundNexusLinkEvents(history.events));
  const inboundLinks = $derived(inboundLinkEvents.length);
  const linkCount = $derived(outboundLinks + inboundLinks);
  const workerCallbackLinks = $derived(
    inboundLinkEvents
      .map(getInboundLinkForEvent)
      .filter((link): link is EventLink => Boolean(link && link.callback)),
  );
  const callbackFallbackLink = $derived(history.initialEvent?.links?.[0]);
  const sharedFilterParams = $derived(getSharedFilterParams(page.url));
  const taskQueue = $derived(workflow?.taskQueue ?? '');
</script>

<div class="flex items-center justify-between">
  <div class="flex items-center gap-2">
    <Link
      href={workflowsHref}
      data-testid="back-to-workflows"
      LeadingIcon={IconChevronLeft}
    >
      {eventId
        ? translate('common.workflows')
        : translate('workflows.back-to-workflows')}
    </Link>
    {#if eventId}
      <Link
        href={routeForWorkflow({
          ...routeParameters,
        })}
        data-testid="back-to-workflow-execution"
        LeadingIcon={IconChevronLeft}
      >
        {runId}
      </Link>
    {/if}
  </div>
</div>
<header class="flex flex-col gap-4">
  <div class="flex flex-col items-start justify-between gap-4 xl:flex-row">
    <div
      class="flex w-full flex-col items-start gap-4 xl:flex-row xl:items-center"
    >
      <div
        class="flex flex-wrap items-center justify-between gap-4 max-xl:w-full"
      >
        {#if workflow}
          <WorkflowStatusBadge
            role="status"
            aria-atomic="true"
            status={workflow.status}
            delayed={isWorkflowDelayed(workflow)}
            taskFailure={isWorkflowTaskFailure(workflow)}
            timeSkippingEnabled={isWorkflowTimeSkippingEnabled(workflow)}
          />
        {/if}
        {#if !xl.current}
          <div class="xl:hidden">
            <WorkflowActions
              resetEvents={history.resetEvents}
              {cancelInProgress}
              workflow={workflow!}
              {namespace}
              first={workflowRelationships.isFirstRun
                ? undefined
                : workflowRelationships.firstRunId}
              next={workflowRelationships.nextRunId}
            />
          </div>
        {/if}
      </div>
      <div class="flex flex-col flex-wrap gap-0">
        <h1
          data-testid="workflow-id-heading"
          class="gap-0 overflow-hidden max-sm:text-xl sm:max-md:text-2xl"
        >
          <Copyable
            copyIconTitle={translate('common.copy-icon-title')}
            copySuccessIconTitle={translate('common.copy-success-icon-title')}
            content={workflowId}
            clickAllToCopy
            container-class="w-full"
            class="overflow-hidden text-ellipsis text-left"
          />
        </h1>
      </div>
    </div>
    {#if xl.current}
      <div class="max-xl:hidden">
        <WorkflowActions
          resetEvents={history.resetEvents}
          {cancelInProgress}
          workflow={workflow!}
          {namespace}
          first={workflowRelationships.isFirstRun
            ? undefined
            : workflowRelationships.firstRunId}
          next={workflowRelationships.nextRunId}
        />
      </div>
    {/if}
  </div>
  <CodecServerErrorBanner />
  <WorkflowDetails
    {history}
    workflow={workflow!}
    firstRunId={workflowRelationships.firstRunId}
    next={workflowRelationships.nextRunId}
  />
  <ExtensionSlot
    name="workflow.header.after-details"
    class="flex w-full flex-col gap-2"
    context={{
      workflow: {
        workflowId,
        runId,
        status: workflow?.status ?? undefined,
        taskQueue: workflow?.taskQueue,
        workflowType: workflow?.name,
      },
    }}
  />
  {#if refreshFailed}
    <div in:fly={{ duration: 200, delay: 100 }}>
      <Alert
        intent="warning"
        title={translate('workflows.workflow-refresh-failed-title')}
        class="max-w-screen-lg xl:w-2/3"
        data-testid="workflow-refresh-failed-alert"
      >
        {refreshesAutomatically
          ? translate('workflows.workflow-refresh-failed-retrying')
          : translate('workflows.workflow-refresh-failed-reload')}
      </Alert>
    </div>
  {/if}
  {#if cancelInProgress}
    <div in:fly={{ duration: 200, delay: 100 }}>
      <Alert
        Icon={IconInfo}
        intent="info"
        title={translate('workflows.cancel-request-sent')}
        class="max-w-screen-lg xl:w-2/3"
      >
        {translate('workflows.cancel-request-sent-description')}
      </Alert>
    </div>
  {/if}
  {#if isPaused}
    {@const pauseInfo = workflow?.workflowExtendedInfo.pauseInfo}
    <div in:fly={{ duration: 200, delay: 100 }}>
      <Alert
        Icon={IconInfo}
        intent="info"
        title={translate('workflows.workflow-paused')}
        class="max-w-screen-lg xl:w-2/3"
        data-testid="workflow-paused-alert"
      >
        <div class="mt-2 flex flex-col gap-2">
          <p>{translate('workflows.workflow-paused-description')}</p>
          <ul class="list-disc pl-6">
            <li>{translate('workflows.workflow-pause-description-item-1')}</li>
            <li>{translate('workflows.workflow-pause-description-item-2')}</li>
            <li>{translate('workflows.workflow-pause-description-item-3')}</li>
          </ul>
          {#if pauseInfo}
            <DetailList aria-label="pause details" rowCount={3}>
              {#if pauseInfo.identity}
                <DetailListLabel>{translate('common.identity')}</DetailListLabel
                >
                <DetailListValue
                  >{pauseInfo.identity ?? 'test@temporal.io'}</DetailListValue
                >
              {/if}
              <DetailListLabel
                >{translate('workflows.paused-time')}</DetailListLabel
              >
              <DetailListTimestampValue timestamp={pauseInfo.pausedTime} />
              {#if pauseInfo.reason}
                <DetailListLabel>{translate('common.reason')}</DetailListLabel>
                <DetailListValue>{pauseInfo.reason}</DetailListValue>
              {/if}
            </DetailList>
          {/if}
        </div>
      </Alert>
    </div>
  {/if}
  {#if workflowHasBeenReset}
    <div in:fly={{ duration: 200, delay: 100 }}>
      <Alert
        Icon={IconInfo}
        intent="info"
        data-testid="workflow-reset-alert"
        title={translate('workflows.reset-success-alert-title')}
        class="max-w-screen-lg xl:w-2/3"
      >
        You can find the resulting Workflow Execution <Link
          href={routeForWorkflow({
            namespace,
            workflow: workflowId,
            run: resetRunId!,
          })}>here</Link
        >.
      </Alert>
    </div>
  {/if}
  {#if headerSnippet}
    {@render headerSnippet()}
  {/if}
  <NoWorkersPollingAlert
    {namespace}
    {taskQueue}
    {runningWithNoWorkers}
    deployment={workerDeployment}
  />
  <CallbackBanner
    callbacks={workflow?.callbacks ?? []}
    {workerCallbackLinks}
    fallbackLink={callbackFallbackLink}
    linksHref={linkCount > 0 ? routeForNexusLinks(routeParameters) : undefined}
    {linkCount}
  />
  <Tabs>
    <TabList label="workflow detail">
      <Tab
        label={translate('workflows.timeline-tab')}
        id="timeline-tab"
        href={routeForTimeline({
          ...routeParameters,
          queryParams: sharedFilterParams,
        })}
        active={pathMatches(
          page.url.pathname,
          routeForTimeline(routeParameters),
        )}
        onClick={() => ($workflowViewPreference = 'timeline')}
      />
      <Tab
        label={translate('workflows.history-tab')}
        id="history-tab"
        href={routeForEventHistory({
          ...routeParameters,
          queryParams: sharedFilterParams,
        })}
        onClick={() => ($workflowViewPreference = 'history')}
        active={pathMatches(
          page.url.pathname,
          routeForEventHistory({
            ...routeParameters,
          }),
        )}
      >
        <BadgeCount value={workflow?.historyEvents ?? 0} />
      </Tab>
      <Tab
        label={translate('workflows.relationships')}
        id="relationships-tab"
        href={routeForRelationships(routeParameters)}
        active={pathMatches(
          page.url.pathname,
          routeForRelationships(routeParameters),
        )}
      >
        <BadgeCount value={workflowRelationships.relationshipCount} />
      </Tab>
      {#if linkCount > 0}
        <Tab
          label={translate('workflows.nexus-links-tab')}
          id="nexus-links-tab"
          href={routeForNexusLinks(routeParameters)}
          active={pathMatches(
            page.url.pathname,
            routeForNexusLinks(routeParameters),
          )}
        >
          <BadgeCount value={linkCount} />
        </Tab>
      {/if}
      <Tab
        label={translate('workflows.workers-tab')}
        id="workers-tab"
        href={routeForWorkflowWorkers(routeParameters)}
        active={pathMatches(
          page.url.pathname,
          routeForWorkflowWorkers(routeParameters),
        )}
      >
        {#if workerCount !== undefined}
          <BadgeCount value={workerCount} />
        {/if}
      </Tab>
      <Tab
        label={translate('workflows.pending-activities-tab')}
        id="pending-activities-tab"
        href={routeForPendingActivities(routeParameters)}
        active={pathMatches(
          page.url.pathname,
          routeForPendingActivities(routeParameters),
        )}
      >
        {#if activitiesCanceled}
          <Badge
            colorScheme="warning"
            Icon={IconCanceled}
            text={String(workflow?.pendingActivities?.length ?? 0)}
          />
        {:else}
          <BadgeCount value={workflow?.pendingActivities?.length ?? 0} />
        {/if}
      </Tab>
      <Tab
        label={translate('workflows.call-stack-tab')}
        id="call-stack-tab"
        href={routeForCallStack(routeParameters)}
        active={pathMatches(
          page.url.pathname,
          routeForCallStack(routeParameters),
        )}
      />
      <Tab
        label={translate('workflows.queries-tab')}
        id="queries-tab"
        href={routeForWorkflowQuery(routeParameters)}
        active={pathMatches(
          page.url.pathname,
          routeForWorkflowQuery(routeParameters),
        )}
      />
      <Tab
        label={translate('workflows.user-metadata-tab')}
        id="user-metadata-tab"
        href={routeForUserMetadata(routeParameters)}
        active={pathMatches(
          page.url.pathname,
          routeForUserMetadata(routeParameters),
        )}
      />
      <Tab
        label={translate('workflows.search-attributes-tab')}
        id="search-attributes-tab"
        href={routeForWorkflowSearchAttributes(routeParameters)}
        active={pathMatches(
          page.url.pathname,
          routeForWorkflowSearchAttributes(routeParameters),
        )}
      />
      <Tab
        label={translate('workflows.memo-tab')}
        id="memo-tab"
        href={routeForWorkflowMemo(routeParameters)}
        active={pathMatches(
          page.url.pathname,
          routeForWorkflowMemo(routeParameters),
        )}
      />
    </TabList>
  </Tabs>
</header>
