<script lang="ts">
  import {
    DetailList,
    DetailListLabel,
    DetailListLinkValue,
    DetailListTextValue,
    DetailListTimestampValue,
    DetailListValue,
  } from '$lib/components/detail-list';
  import NexusOperationInputAndOutcome from '$lib/components/standalone-nexus-operations/nexus-operation-input-and-outcome.svelte';
  import Card from '$lib/holocene/card.svelte';
  import CodeBlock from '$lib/holocene/code-block.svelte';
  import { translate } from '$lib/i18n/translate';
  import { Badge } from '$lib/io/badge';
  import { IconFilter, IconRetry } from '$lib/io/icon';
  import {
    eventLinkTargetTypeLabel,
    toEventLinkView,
  } from '$lib/utilities/event-link';
  import {
    durationStringToMilliseconds,
    formatExecutionDuration,
  } from '$lib/utilities/format-time';
  import { routeForStandaloneNexusOperationsWithQuery } from '$lib/utilities/route-for';
  import {
    toNexusOperationCancellationStateReadable,
    toPendingNexusOperationStateReadable,
  } from '$lib/utilities/screaming-enums';
  import { nexusOperationExecution } from '$lib/utilities/standalone-nexus-operation-poller.svelte';
  import { fromSeconds } from '$lib/utilities/to-duration';

  interface Props {
    namespace: string;
  }

  let { namespace }: Props = $props();

  const info = $derived($nexusOperationExecution?.info);

  const hasLastAttemptFailure = $derived(!!info?.lastAttemptFailure);
  const isRetrying = $derived((info?.attempt ?? 0) > 1);
  const hasState = $derived(
    !!info?.state &&
      String(info.state) !== 'PENDING_NEXUS_OPERATION_STATE_UNSPECIFIED',
  );
  const hasNexusHeader = $derived(
    Object.keys(info?.nexusHeader ?? {}).length > 0,
  );

  const nexusOperationLink = $derived(info?.links?.[0]);
  const handlerLink = $derived(
    nexusOperationLink
      ? toEventLinkView(nexusOperationLink, { namespace })
      : null,
  );
  const handlerNamespace = $derived(handlerLink?.namespace ?? null);
  const handlerTargetType = $derived(
    handlerLink ? eventLinkTargetTypeLabel(handlerLink.variant) : undefined,
  );
  const operationDetailsRowCount = $derived(
    4 +
      (info?.blockedReason ? 1 : 0) +
      (handlerLink ? 1 : 0) +
      (handlerTargetType ? 1 : 0) +
      (handlerNamespace ? 1 : 0),
  );

  const endpointFilterLink = $derived(
    info
      ? routeForStandaloneNexusOperationsWithQuery(
          { namespace },
          `Endpoint="${info.endpoint}"`,
        )
      : null,
  );
  const serviceFilterLink = $derived(
    info
      ? routeForStandaloneNexusOperationsWithQuery(
          { namespace },
          `Service="${info.service}"`,
        )
      : null,
  );
  const operationFilterLink = $derived(
    info
      ? routeForStandaloneNexusOperationsWithQuery(
          { namespace },
          `Operation="${info.operation}"`,
        )
      : null,
  );
</script>

{#if $nexusOperationExecution && info}
  <NexusOperationInputAndOutcome
    input={$nexusOperationExecution.input ?? undefined}
    result={$nexusOperationExecution.result ?? undefined}
    failure={$nexusOperationExecution.failure ?? undefined}
    isPending={info.status === 'NEXUS_OPERATION_EXECUTION_STATUS_RUNNING'}
  />
  <Card class="space-y-6">
    <h5 class="break-all">{info.operationId}</h5>

    <div class="space-y-4">
      <h5 class="text-secondary">
        {translate('standalone-nexus-operations.run-details-section')}
      </h5>
      <DetailList
        rowCount={7}
        aria-label={translate(
          'standalone-nexus-operations.run-details-section',
        )}
        class="gap-y-4"
      >
        <DetailListLabel
          >{translate(
            'standalone-nexus-operations.schedule-time',
          )}</DetailListLabel
        >
        <DetailListTimestampValue timestamp={info.scheduleTime} />
        <DetailListLabel
          >{translate(
            'standalone-nexus-operations.expiration-time',
          )}</DetailListLabel
        >
        <DetailListTimestampValue
          timestamp={info.expirationTime}
          fallback="-"
        />
        <DetailListLabel
          >{translate(
            'standalone-nexus-operations.close-time',
          )}</DetailListLabel
        >
        <DetailListTimestampValue timestamp={info.closeTime} fallback="-" />
        <DetailListLabel
          >{translate(
            'standalone-nexus-operations.execution-duration',
          )}</DetailListLabel
        >
        <DetailListTextValue
          text={info.executionDuration
            ? formatExecutionDuration(
                durationStringToMilliseconds(info.executionDuration),
              )
            : '-'}
        />
        <DetailListLabel
          >{translate('standalone-nexus-operations.run-id')}</DetailListLabel
        >
        <DetailListTextValue copyable text={info.runId ?? ''} />
        <DetailListLabel
          >{translate(
            'standalone-nexus-operations.request-id',
          )}</DetailListLabel
        >
        <DetailListTextValue text={info.requestId ?? ''} />
        {#if info.operationToken}
          <DetailListLabel
            >{translate(
              'standalone-nexus-operations.operation-token',
            )}</DetailListLabel
          >
          <DetailListTextValue copyable text={info.operationToken} />
        {/if}
      </DetailList>
    </div>

    <div class="space-y-4">
      <h5 class="text-secondary">
        {translate('standalone-nexus-operations.start-attempts')}
      </h5>
      <DetailList
        rowCount={3}
        aria-label={translate('standalone-nexus-operations.start-attempts')}
        class="gap-y-4"
      >
        <DetailListLabel
          >{translate(
            'standalone-nexus-operations.start-attempts',
          )}</DetailListLabel
        >
        <DetailListValue class="items-center gap-1">
          <Badge
            text={String(info.attempt ?? 0)}
            colorScheme={isRetrying ? 'danger' : 'neutral'}
            Icon={IconRetry}
          />
          {#if hasState}
            <Badge
              text={String(
                toPendingNexusOperationStateReadable(info.state ?? undefined),
              )}
              colorScheme="info"
            />
          {/if}
        </DetailListValue>
        <DetailListLabel
          >{translate(
            'standalone-nexus-operations.last-attempt-complete-time',
          )}</DetailListLabel
        >
        <DetailListTimestampValue
          timestamp={info.lastAttemptCompleteTime}
          fallback="-"
        />
        <DetailListLabel
          >{translate(
            'standalone-nexus-operations.next-attempt-schedule-time',
          )}</DetailListLabel
        >
        <DetailListTimestampValue
          timestamp={info.nextAttemptScheduleTime}
          fallback="-"
        />
      </DetailList>
      {#if hasLastAttemptFailure}
        <div class="space-y-2">
          <p class="font-medium text-secondary">
            {translate('standalone-nexus-operations.last-attempt-failure')}
          </p>
          <CodeBlock
            content={JSON.stringify(info.lastAttemptFailure, null, 2)}
          />
        </div>
      {/if}
    </div>

    <div class="space-y-4">
      <h5 class="text-secondary">
        {translate('standalone-nexus-operations.operation-details-section')}
      </h5>
      {#if handlerLink?.href}
        <p class="text-sm text-secondary">
          {translate('standalone-nexus-operations.handler-namespace-note')}
        </p>
      {/if}
      <DetailList
        rowCount={operationDetailsRowCount}
        aria-label={translate(
          'standalone-nexus-operations.operation-details-section',
        )}
        class="gap-y-4"
      >
        <DetailListLabel
          >{translate(
            'standalone-nexus-operations.operation-id',
          )}</DetailListLabel
        >
        <DetailListTextValue copyable text={info.operationId ?? ''} />
        <DetailListLabel
          >{translate(
            'standalone-nexus-operations.endpoint-name',
          )}</DetailListLabel
        >
        {#if endpointFilterLink}
          <DetailListLinkValue
            copyable
            Icon={IconFilter}
            text={info.endpoint ?? ''}
            href={endpointFilterLink}
          />
        {:else}
          <DetailListTextValue text={info.endpoint ?? ''} />
        {/if}
        <DetailListLabel
          >{translate(
            'standalone-nexus-operations.service-name',
          )}</DetailListLabel
        >
        {#if serviceFilterLink}
          <DetailListLinkValue
            copyable
            Icon={IconFilter}
            text={info.service ?? ''}
            href={serviceFilterLink}
          />
        {:else}
          <DetailListTextValue text={info.service ?? ''} />
        {/if}
        <DetailListLabel
          >{translate(
            'standalone-nexus-operations.operation-name',
          )}</DetailListLabel
        >
        {#if operationFilterLink}
          <DetailListLinkValue
            copyable
            Icon={IconFilter}
            text={info.operation ?? ''}
            href={operationFilterLink}
          />
        {:else}
          <DetailListTextValue text={info.operation ?? ''} />
        {/if}
        {#if info.blockedReason}
          <DetailListLabel
            >{translate(
              'standalone-nexus-operations.blocked-reason',
            )}</DetailListLabel
          >
          <DetailListTextValue text={info.blockedReason} />
        {/if}
        {#if handlerLink}
          <DetailListLabel>{translate('nexus.handler-target')}</DetailListLabel>
          {#if handlerLink.href}
            <DetailListLinkValue
              text={handlerLink.value}
              href={handlerLink.href}
            />
          {:else}
            <DetailListTextValue text={handlerLink.value} />
          {/if}
          {#if handlerTargetType}
            <DetailListLabel
              >{translate('nexus.handler-target-type')}</DetailListLabel
            >
            <DetailListTextValue text={handlerTargetType} />
          {/if}
          {#if handlerNamespace}
            <DetailListLabel
              >{translate('nexus.handler-namespace')}</DetailListLabel
            >
            {#if handlerNamespace.href}
              <DetailListLinkValue
                text={handlerNamespace.value}
                href={handlerNamespace.href}
              />
            {:else}
              <DetailListTextValue text={handlerNamespace.value} />
            {/if}
          {/if}
        {/if}
      </DetailList>

      {#if hasNexusHeader}
        <div class="space-y-2">
          <p class="font-medium text-secondary">
            {translate('standalone-nexus-operations.nexus-header')}
          </p>
          <CodeBlock content={JSON.stringify(info.nexusHeader, null, 2)} />
        </div>
      {/if}
    </div>

    <div class="space-y-4">
      <h5 class="text-secondary">
        {translate('standalone-nexus-operations.timeout-configuration')}
      </h5>
      <DetailList
        rowCount={3}
        aria-label={translate(
          'standalone-nexus-operations.timeout-configuration',
        )}
        class="gap-y-4"
      >
        <DetailListLabel
          >{translate(
            'standalone-nexus-operations.schedule-to-close-timeout',
          )}</DetailListLabel
        >
        <DetailListTextValue text={fromSeconds(info.scheduleToCloseTimeout)} />
        <DetailListLabel
          >{translate(
            'standalone-nexus-operations.schedule-to-start-timeout',
          )}</DetailListLabel
        >
        <DetailListTextValue text={fromSeconds(info.scheduleToStartTimeout)} />
        <DetailListLabel
          >{translate(
            'standalone-nexus-operations.start-to-close-timeout',
          )}</DetailListLabel
        >
        <DetailListTextValue text={fromSeconds(info.startToCloseTimeout)} />
      </DetailList>
    </div>

    {#if info.cancellationInfo}
      <div class="space-y-4">
        <h5 class="text-secondary">
          {translate('standalone-nexus-operations.cancellation-info')}
        </h5>
        <DetailList
          rowCount={5}
          aria-label={translate(
            'standalone-nexus-operations.cancellation-info',
          )}
        >
          <DetailListLabel
            >{translate(
              'standalone-nexus-operations.cancellation-requested-time',
            )}</DetailListLabel
          >
          <DetailListTimestampValue
            timestamp={info.cancellationInfo.requestedTime}
            fallback="-"
          />
          <DetailListLabel
            >{translate(
              'standalone-nexus-operations.cancellation-state',
            )}</DetailListLabel
          >
          <DetailListTextValue
            text={toNexusOperationCancellationStateReadable(
              info.cancellationInfo.state,
            )}
          />
          <DetailListLabel
            >{translate('standalone-nexus-operations.attempt')}</DetailListLabel
          >
          <DetailListTextValue text={String(info.cancellationInfo.attempt)} />
          <DetailListLabel
            >{translate(
              'standalone-nexus-operations.cancellation-reason',
            )}</DetailListLabel
          >
          <DetailListTextValue text={info.cancellationInfo.reason ?? ''} />
          {#if info.cancellationInfo.blockedReason}
            <DetailListLabel
              >{translate(
                'standalone-nexus-operations.blocked-reason',
              )}</DetailListLabel
            >
            <DetailListTextValue text={info.cancellationInfo.blockedReason} />
          {/if}
        </DetailList>
        {#if info.cancellationInfo.lastAttemptFailure}
          <div class="space-y-2">
            <p class="font-medium text-secondary">
              {translate('standalone-nexus-operations.last-attempt-failure')}
            </p>
            <CodeBlock
              content={JSON.stringify(
                info.cancellationInfo.lastAttemptFailure,
                null,
                2,
              )}
            />
          </div>
        {/if}
      </div>
    {/if}
  </Card>
{/if}
