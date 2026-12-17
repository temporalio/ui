<script lang="ts">
  import {
    DetailList,
    DetailListLabel,
    DetailListLinkValue,
    DetailListTextValue,
    DetailListTimestampValue,
  } from '$lib/components/detail-list';
  import DetailListValue from '$lib/components/detail-list/detail-list-value.svelte';
  import PayloadCodeBlock from '$lib/components/payload/payload-code-block.svelte';
  import ActivityExecutionInputAndOutcome from '$lib/components/standalone-activities/activity-input-and-outcome.svelte';
  import PendingActivityState from '$lib/components/standalone-activities/pending-activity-state.svelte';
  import Card from '$lib/holocene/card.svelte';
  import CodeBlock from '$lib/holocene/code-block.svelte';
  import { translate } from '$lib/i18n/translate';
  import { Badge } from '$lib/io/badge';
  import { BadgeCount } from '$lib/io/badge-count';
  import type { ResolvedPrincipal } from '$lib/types/activity-execution';
  import {
    formatAttemptsLeft,
    formatMaximumAttempts,
  } from '$lib/utilities/format-event-attributes';
  import { formatDurationAbbreviated } from '$lib/utilities/format-time';
  import { routeForTaskQueue } from '$lib/utilities/route-for';
  import { activityExecution } from '$lib/utilities/standalone-activity-poller.svelte';
  import { fromSeconds } from '$lib/utilities/to-duration';

  interface Props {
    namespace: string;
  }

  let { namespace }: Props = $props();

  const isClosed = $derived(
    $activityExecution?.info?.status !== 'ACTIVITY_EXECUTION_STATUS_RUNNING' &&
      $activityExecution?.info?.status !== 'ACTIVITY_EXECUTION_STATUS_PAUSED',
  );

  const isRetrying = $derived(
    $activityExecution?.info?.status === 'ACTIVITY_EXECUTION_STATUS_RUNNING' &&
      ($activityExecution?.info?.attempt ?? 0) > 1,
  );

  const nextRetryDelay = $derived(
    $activityExecution?.info?.lastFailure?.applicationFailureInfo
      ?.nextRetryDelay,
  );

  const handoffOptions = $derived($activityExecution?.info.handoffOptions);
  const handoffTimeouts = $derived([
    {
      label: translate('standalone-activities.start-to-handoff-timeout'),
      value: fromSeconds(handoffOptions?.startToHandoffTimeout ?? ''),
    },
    {
      label: translate('standalone-activities.handoff-to-close-timeout'),
      value: fromSeconds(handoffOptions?.handoffToCloseTimeout ?? ''),
    },
    {
      label: translate('standalone-activities.handoff-heartbeat-timeout'),
      value: fromSeconds(handoffOptions?.heartbeatTimeout ?? ''),
    },
  ]);

  const hasPrincipals = $derived(
    [
      $activityExecution?.info?.startedByPrincipal,
      $activityExecution?.info?.lastWorkerPrincipal,
      $activityExecution?.info?.closedByPrincipal,
    ].some((principal) => principal?.nameAtWriteTime),
  );

  const hasCodeBlocks = $derived(
    !!(
      $activityExecution?.info?.lastFailure ||
      $activityExecution?.info?.retryPolicy ||
      $activityExecution?.info?.heartbeatDetails ||
      $activityExecution?.info?.header
    ),
  );
</script>

{#snippet activityExecutionAttempts(
  attempt: number,
  maximumAttempts: number | null,
)}
  <DetailListLabel class="flex items-center"
    >{translate('standalone-activities.attempt')}</DetailListLabel
  >
  <DetailListValue>
    <BadgeCount
      value={attempt}
      total={formatMaximumAttempts(maximumAttempts)}
    />

    {#if maximumAttempts && !isClosed}
      <p class="ml-1 text-secondary">
        {formatAttemptsLeft(maximumAttempts, attempt)} remaining
      </p>
    {/if}
  </DetailListValue>
{/snippet}

{#snippet principal(
  label: string,
  value: ResolvedPrincipal | null | undefined,
  identity: string | null = null,
)}
  <DetailListLabel>{label}</DetailListLabel>
  {#if value?.nameAtWriteTime}
    <DetailListValue class="min-w-0">
      <div
        class="grid min-w-0 items-center gap-1.5 max-md:grid-cols-[minmax(0,1fr)] max-md:gap-1 md:[grid-template-columns:var(--cols)]"
        style:--cols={[
          identity && 'minmax(0,max-content) max-content',
          value.type && 'max-content',
          'minmax(0,max-content)',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {#if identity}
          <span class="truncate" title={identity}>{identity}</span>
          <span class="text-secondary max-md:hidden" aria-hidden="true">•</span>
        {/if}
        {#if value.type}
          <Badge text={value.type} size="sm" class="justify-self-start" />
        {/if}
        <span class="truncate" title={value.nameAtWriteTime}
          >{value.nameAtWriteTime}</span
        >
      </div>
    </DetailListValue>
  {:else}
    <DetailListTextValue text="-" />
  {/if}
{/snippet}

{#if $activityExecution}
  <ActivityExecutionInputAndOutcome
    input={$activityExecution.input}
    outcome={$activityExecution.outcome}
  />
  <Card class="space-y-4">
    <h4>{$activityExecution.info.activityType?.name ?? ''}</h4>
    <div class={hasCodeBlocks ? 'grid grid-cols-1 gap-4 lg:grid-cols-2' : ''}>
      <div
        class={hasCodeBlocks
          ? 'space-y-4'
          : 'grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3'}
      >
        {#if !isClosed}
          <div class="space-y-2">
            <h5>
              {translate('standalone-activities.current-state')}
            </h5>
            <DetailList
              rowCount={2}
              aria-label={translate('standalone-activities.current-state')}
            >
              <DetailListLabel
                >{translate('standalone-activities.run-state')}</DetailListLabel
              >
              <DetailListValue>
                <PendingActivityState
                  runState={$activityExecution.info.runState}
                />
              </DetailListValue>
              {@render activityExecutionAttempts(
                $activityExecution.info.attempt ?? 0,
                $activityExecution.info.retryPolicy?.maximumAttempts ?? null,
              )}
            </DetailList>
          </div>
        {/if}

        {#if isRetrying}
          <div class="space-y-2">
            <h5>
              {translate('standalone-activities.retry-state')}
            </h5>
            <DetailList
              rowCount={3 + (nextRetryDelay ? 1 : 0)}
              aria-label={translate('standalone-activities.retry-state')}
            >
              <DetailListLabel
                >{translate(
                  'standalone-activities.current-retry-interval',
                )}</DetailListLabel
              >
              <DetailListTextValue
                text={fromSeconds(
                  $activityExecution.info.currentRetryInterval,
                ) || '-'}
              />

              {#if nextRetryDelay}
                <DetailListLabel
                  >{translate(
                    'standalone-activities.next-retry-delay',
                  )}</DetailListLabel
                >
                <DetailListTextValue text={fromSeconds(nextRetryDelay)} />
              {/if}

              <DetailListLabel
                >{translate(
                  'standalone-activities.last-attempt-complete-time',
                )}</DetailListLabel
              >
              <DetailListTimestampValue
                timestamp={$activityExecution.info.lastAttemptCompleteTime}
                fallback="-"
              />

              <DetailListLabel
                >{translate(
                  'standalone-activities.next-attempt-schedule-time',
                )}</DetailListLabel
              >
              <DetailListTimestampValue
                timestamp={$activityExecution.info.nextAttemptScheduleTime}
                fallback="-"
              />
            </DetailList>
          </div>
        {/if}

        <div class="space-y-2">
          <h5>
            {translate('standalone-activities.timing-and-progress')}
          </h5>
          <DetailList
            rowCount={5 +
              (isClosed && $activityExecution.info.attempt != null ? 1 : 0)}
            aria-label={translate('standalone-activities.timing-and-progress')}
          >
            {#if isClosed}
              {#if $activityExecution.info.attempt != undefined}
                {#if $activityExecution.info.attempt > 1}
                  {@render activityExecutionAttempts(
                    $activityExecution.info.attempt,
                    $activityExecution.info.retryPolicy?.maximumAttempts ??
                      null,
                  )}
                {:else}
                  <DetailListLabel
                    >{translate(
                      'standalone-activities.attempt',
                    )}</DetailListLabel
                  >
                  <DetailListTextValue
                    text={String($activityExecution.info.attempt)}
                  />
                {/if}
              {/if}
            {/if}
            <DetailListLabel
              >{translate(
                'standalone-activities.schedule-time',
              )}</DetailListLabel
            >
            <DetailListTimestampValue
              timestamp={$activityExecution.info.scheduleTime}
            />
            <DetailListLabel
              >{translate('standalone-activities.start-delay')}</DetailListLabel
            >
            <DetailListTextValue
              text={fromSeconds($activityExecution.info.startDelay ?? '') ||
                '-'}
            />
            <DetailListLabel
              >{translate(
                'standalone-activities.execution-time',
              )}</DetailListLabel
            >
            <DetailListTextValue
              text={formatDurationAbbreviated(
                $activityExecution.info.executionTime ?? '',
              ) || '-'}
            />
            <DetailListLabel
              >{translate(
                'standalone-activities.last-started-time',
              )}</DetailListLabel
            >
            <DetailListTimestampValue
              timestamp={$activityExecution.info.lastStartedTime}
              fallback="-"
            />
            <DetailListLabel
              >{translate(
                'standalone-activities.async-handoff-time',
              )}</DetailListLabel
            >
            <DetailListTimestampValue
              timestamp={$activityExecution.info.handoffTime}
              fallback="-"
            />
          </DetailList>
        </div>

        <div class="space-y-2">
          <h5>
            {translate('standalone-activities.health')}
          </h5>
          <DetailList
            rowCount={3}
            aria-label={translate('standalone-activities.health')}
          >
            <DetailListLabel
              >{translate(
                'standalone-activities.last-heartbeat',
              )}</DetailListLabel
            >
            <DetailListTimestampValue
              timestamp={$activityExecution.info.lastHeartbeatTime}
              fallback="-"
            />
            <DetailListLabel
              >{translate(
                'standalone-activities.heartbeat-timeout',
              )}</DetailListLabel
            >
            <DetailListTextValue
              text={fromSeconds($activityExecution.info.heartbeatTimeout) ||
                '-'}
            />
            <DetailListLabel
              >{translate(
                'standalone-activities.total-heartbeats',
              )}</DetailListLabel
            >
            <DetailListTextValue
              text={$activityExecution.info.totalHeartbeatCount ?? '-'}
            />
          </DetailList>
        </div>

        <div class="space-y-2">
          <h5>
            {translate('standalone-activities.timeout-configuration')}
          </h5>
          <DetailList
            rowCount={3 + handoffTimeouts.length}
            aria-label={translate(
              'standalone-activities.timeout-configuration',
            )}
          >
            <DetailListLabel
              >{translate(
                'standalone-activities.schedule-to-start-timeout',
              )}</DetailListLabel
            >
            <DetailListTextValue
              text={fromSeconds(
                $activityExecution.info.scheduleToStartTimeout,
              ) || '-'}
            />
            <DetailListLabel
              >{translate(
                'standalone-activities.schedule-to-close-timeout',
              )}</DetailListLabel
            >
            <DetailListTextValue
              text={fromSeconds(
                $activityExecution.info.scheduleToCloseTimeout,
              ) || '-'}
            />
            <DetailListLabel
              >{translate(
                'standalone-activities.start-to-close-timeout',
              )}</DetailListLabel
            >
            <DetailListTextValue
              text={fromSeconds($activityExecution.info.startToCloseTimeout) ||
                '-'}
            />
            {#each handoffTimeouts as { label, value } (label)}
              <DetailListLabel>{label}</DetailListLabel>
              <DetailListTextValue text={value || '-'} />
            {/each}
          </DetailList>
        </div>

        {#if hasPrincipals}
          <div class="space-y-2">
            <h5>
              {translate('standalone-activities.principals')}
            </h5>
            <DetailList
              rowCount={3}
              aria-label={translate('standalone-activities.principals')}
            >
              {@render principal(
                translate('standalone-activities.started-by'),
                $activityExecution.info.startedByPrincipal,
              )}
              {@render principal(
                translate('standalone-activities.last-worker'),
                $activityExecution.info.lastWorkerPrincipal,
                $activityExecution.info.lastWorkerIdentity,
              )}
              {@render principal(
                translate('standalone-activities.closed-by'),
                $activityExecution.info.closedByPrincipal,
              )}
            </DetailList>
          </div>
        {/if}

        <div class="space-y-2">
          <h5>
            {translate('standalone-activities.worker')}
          </h5>
          <DetailList
            rowCount={2}
            aria-label={translate('standalone-activities.worker')}
          >
            <DetailListLabel
              >{translate('standalone-activities.task-queue')}</DetailListLabel
            >
            <DetailListLinkValue
              href={routeForTaskQueue({
                namespace,
                queue: $activityExecution.info.taskQueue ?? '',
              })}
              text={$activityExecution.info.taskQueue ?? ''}
            />

            <DetailListLabel
              >{translate(
                'standalone-activities.last-worker-identity',
              )}</DetailListLabel
            >
            <DetailListTextValue
              text={$activityExecution.info.lastWorkerIdentity ?? '-'}
            />
          </DetailList>
        </div>

        {#if $activityExecution.info.priority}
          {@const { priorityKey, fairnessKey, fairnessWeight } =
            $activityExecution.info.priority}
          {@const priorityRowCount =
            (priorityKey ? 1 : 0) +
            (fairnessKey ? 1 : 0) +
            (fairnessWeight ? 1 : 0)}
          {#if priorityRowCount > 0}
            <div class="space-y-2">
              <h5>
                {translate('standalone-activities.priority')}
              </h5>
              <DetailList
                rowCount={priorityRowCount}
                aria-label={translate('standalone-activities.priority')}
              >
                {#if priorityKey}
                  <DetailListLabel
                    >{translate(
                      'standalone-activities.priority-key',
                    )}</DetailListLabel
                  >
                  <DetailListTextValue text={String(priorityKey)} />
                {/if}
                {#if fairnessKey}
                  <DetailListLabel
                    >{translate(
                      'standalone-activities.fairness-key',
                    )}</DetailListLabel
                  >
                  <DetailListTextValue text={fairnessKey} />
                {/if}
                {#if fairnessWeight != null}
                  <DetailListLabel
                    >{translate(
                      'standalone-activities.fairness-weight',
                    )}</DetailListLabel
                  >
                  <DetailListTextValue text={String(fairnessWeight)} />
                {/if}
              </DetailList>
            </div>
          {/if}
        {/if}
      </div>
      {#if hasCodeBlocks}
        <div class="space-y-2">
          {#if $activityExecution.info.lastFailure}
            <div class="space-y-2">
              <p class="font-medium text-secondary">
                {translate('standalone-activities.last-failure')}
              </p>
              <PayloadCodeBlock
                value={$activityExecution.info.lastFailure}
                label={translate('standalone-activities.last-failure')}
              />
            </div>
          {/if}
          {#if $activityExecution.info.retryPolicy}
            <div class="space-y-2">
              <p class="font-medium text-secondary">
                {translate('standalone-activities.retry-policy')}
              </p>
              <CodeBlock
                content={JSON.stringify(
                  $activityExecution.info.retryPolicy,
                  null,
                  2,
                )}
                label={translate('standalone-activities.retry-policy')}
              />
            </div>
          {/if}
          {#if $activityExecution.info.heartbeatDetails}
            <div class="space-y-2">
              <p class="font-medium text-secondary">
                {translate('standalone-activities.heartbeat-details')}
              </p>
              <PayloadCodeBlock
                value={$activityExecution.info.heartbeatDetails}
                label={translate('standalone-activities.heartbeat-details')}
              />
            </div>
          {/if}
          {#if $activityExecution.info.header?.fields}
            <div class="space-y-2">
              <p class="font-medium text-secondary">
                {translate('standalone-activities.header')}
              </p>
              <PayloadCodeBlock
                value={$activityExecution.info.header.fields}
                label={translate('standalone-activities.header')}
              />
            </div>
          {/if}
        </div>
      {/if}
    </div>
  </Card>
{/if}
