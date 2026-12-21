<script lang="ts">
  import { omit } from 'es-toolkit';
  import type { Snippet } from 'svelte';

  import EventStatusBadge from '$lib/components/event/event-status-badge.svelte';
  import PayloadCodeBlock from '$lib/components/payload/payload-code-block.svelte';
  import { timestamp } from '$lib/components/timestamp.svelte';
  import Accordion from '$lib/holocene/accordion/accordion.svelte';
  import CodeBlock from '$lib/holocene/code-block.svelte';
  import { translate } from '$lib/i18n/translate';
  import { BadgeCount } from '$lib/io/badge-count';
  import { pauseLiveUpdates } from '$lib/stores/events';
  import type { PendingActivity, WorkflowEvent } from '$lib/types/events';
  import type { WorkflowExecution } from '$lib/types/workflows';
  import { hasPopulatedActivityOptions } from '$lib/utilities/activity-options';
  import { getUpdatedActivityOptions } from '$lib/utilities/activity-options-diff';
  import {
    formatAttemptsLeft,
    formatMaximumAttempts,
    formatRetryExpiration,
  } from '$lib/utilities/format-event-attributes';
  import { formatDuration, getDuration } from '$lib/utilities/format-time';
  import { getPendingActivityElapsed } from '$lib/utilities/pending-activity-elapsed';
  import { getPendingActivityTimeouts } from '$lib/utilities/pending-activity-timeouts';
  import { toTimeDifference } from '$lib/utilities/to-time-difference';
  import {
    getWorkflowCurrentTime,
    getWorkflowVirtualTime,
  } from '$lib/utilities/workflow-time-skipping';

  let {
    activity,
    totalPending,
    scheduledEvent,
    workflow,
    actions,
  }: {
    activity: PendingActivity;
    totalPending?: number;
    scheduledEvent?: WorkflowEvent;
    workflow: WorkflowExecution;
    actions?: Snippet<[PendingActivity]>;
  } = $props();
  const failed = $derived(
    (activity.attempt ?? 0) > 1 && !!activity.lastFailure,
  );

  const updatedOptions = $derived(
    getUpdatedActivityOptions(
      activity.activityOptions,
      scheduledEvent?.activityTaskScheduledEventAttributes,
    ),
  );
  const timeouts = $derived(
    getPendingActivityTimeouts(
      hasPopulatedActivityOptions(activity.activityOptions)
        ? activity.activityOptions
        : scheduledEvent?.activityTaskScheduledEventAttributes,
    ),
  );

  let browserNow = $state(Date.now());
  const virtualTime = $derived(getWorkflowVirtualTime(workflow));
  const currentTime = $derived(getWorkflowCurrentTime(workflow, browserNow));

  let cardElement = $state<HTMLElement | undefined>(undefined);
  let isVisible = $state(true);

  $effect(() => {
    if (!cardElement) {
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      isVisible = entries[0].isIntersecting;
    });
    observer.observe(cardElement);
    return () => observer.disconnect();
  });

  $effect(() => {
    void workflow;
    void activity;
    browserNow = Date.now();
  });

  $effect(() => {
    if (!isVisible) {
      return;
    }
    if ($pauseLiveUpdates || workflow.endTime || virtualTime !== undefined) {
      return;
    }
    if (!(workflow.isRunning || workflow.isPaused)) {
      return;
    }

    browserNow = Date.now();
    const interval = setInterval(() => {
      browserNow = Date.now();
    }, 1000);
    return () => clearInterval(interval);
  });

  const elapsed = $derived(
    getPendingActivityElapsed(activity, scheduledEvent?.eventTime, currentTime),
  );
</script>

<div
  bind:this={cardElement}
  class="flex flex-1 cursor-default flex-col gap-2 border-b border-primary bg-surface-primary p-4 text-primary"
>
  <div class="flex flex-1 flex-wrap justify-between gap-2">
    <div class="flex flex-wrap items-center space-x-3">
      <EventStatusBadge status={activity.paused ? 'Paused' : activity.state} />
      <h4>{activity.activityType}</h4>
    </div>
    {@render actions?.(activity)}
  </div>
  <div class="flex flex-1 flex-col gap-4 xl:flex-row">
    <div class="flex w-full flex-col gap-1 xl:w-1/2">
      {@render detail(translate('workflows.activity-id'), activity.activityId)}
      {#if activity.paused && activity.pauseInfo}
        {@render detail(
          translate('activities.paused-by'),
          activity.pauseInfo?.manual?.identity || '',
        )}
        {@render detail(
          translate('activities.paused-since'),
          $timestamp(activity.pauseInfo?.pauseTime),
        )}
        {@render detail(
          translate('activities.pause-reason'),
          activity.pauseInfo?.manual?.reason || '-',
        )}
      {/if}
      {@render detail(translate('workflows.attempt'), attempts)}
      {#each timeouts as timeout (timeout.field)}
        {@render detail(
          translate(timeout.label),
          timeout.formatted || translate('workflows.timeout-not-set'),
        )}
      {/each}
      {#if elapsed.currentAttempt}
        {@render detail(
          translate('workflows.current-attempt-elapsed'),
          elapsed.currentAttempt,
        )}
      {/if}
      {#if elapsed.total}
        {@render detail(translate('workflows.total-elapsed'), elapsed.total)}
      {/if}
      {#if activity.scheduledTime}
        {@const timeDifference = toTimeDifference({
          date: activity.scheduledTime,
          now: currentTime,
          negativeDefault: '',
        })}
        {#if timeDifference}
          {@render nextRetry(timeDifference)}
        {/if}
      {/if}
      {#if activity.lastAttemptCompleteTime}
        {@render detail(
          translate('workflows.last-attempt-completed-time'),
          $timestamp(activity.lastAttemptCompleteTime),
        )}
      {/if}
      {#if activity.expirationTime}
        {@render detail(
          translate('workflows.retry-expiration'),
          formatRetryExpiration(
            activity.maximumAttempts ?? 0,
            formatDuration(
              getDuration({
                start: currentTime,
                end: activity.expirationTime,
              }) ?? '',
            ),
          ),
        )}
      {/if}
      {#if activity.lastHeartbeatTime}
        {@render detail(
          translate('workflows.last-heartbeat'),
          $timestamp(activity.lastHeartbeatTime),
        )}
      {/if}
      {#if activity.lastStartedTime}
        {@render detail(
          translate('workflows.last-started-time'),
          $timestamp(activity.lastStartedTime),
        )}
      {/if}
      {#if activity.lastWorkerIdentity}
        {@render detail(
          translate('workflows.last-worker-identity'),
          activity.lastWorkerIdentity,
        )}
      {/if}
      {#if activity.priority}
        {#if activity.priority.priorityKey}
          {@render detail(
            translate('workflows.priority'),
            activity.priority.priorityKey,
          )}
        {/if}
        {#if activity.priority.fairnessKey}
          {@render detail(
            translate('workflows.fairness'),
            activity.priority.fairnessKey,
          )}
        {/if}
      {/if}
      {#if updatedOptions.length}
        <p class="mt-2 text-sm text-secondary">
          {translate('activities.updated-activity-options')}
        </p>
        {#each updatedOptions as option (option.field)}
          {@render detail(translate(option.label), option.current || '-')}
        {/each}
      {/if}
    </div>
    <div class="flex w-full flex-col gap-4 md:flex-1 xl:w-1/2">
      {#if failed}
        {#if (totalPending ?? 0) > 20}
          {@render failuresAccordion()}
        {:else}
          {@render failuresCodeBlock()}
        {/if}
      {/if}
      {#if activity.heartbeatDetails}
        {@render heartbeat()}
      {/if}
    </div>
  </div>
</div>

{#snippet detail(label: string, value: string | number | Snippet)}
  <div class="flex items-start gap-4">
    <p class="min-w-56 text-sm text-secondary">
      {label}
    </p>
    <p class="w-full whitespace-pre-line">
      {#if typeof value === 'string' || typeof value === 'number'}
        {value}
      {:else}
        {@render value?.()}
      {/if}
    </p>
  </div>
{/snippet}

{#snippet heartbeat()}
  <div>
    <p class="text-sm text-secondary">
      {translate('workflows.heartbeat-details')}
    </p>
    {#key activity.attempt}
      {#if activity.heartbeatDetails}
        <PayloadCodeBlock
          value={activity.heartbeatDetails}
          label={translate('workflows.heartbeat-details')}
          maxHeight={384}
        />
      {/if}
    {/key}
  </div>
{/snippet}

{#snippet failuresCodeBlock()}
  <div class="flex flex-col gap-2">
    <div class="flex flex-1 flex-col">
      {#if activity.lastFailure}
        <p class="text-sm text-secondary">
          {translate('workflows.last-failure')}
        </p>
        {#key activity.attempt}
          <PayloadCodeBlock
            value={omit(activity.lastFailure, ['stackTrace'])}
            label={translate('workflows.last-failure')}
            maxHeight={384}
          />
        {/key}
      {/if}
    </div>
    {#if activity.lastFailure?.stackTrace}
      <div>
        <p class="text-sm text-secondary">
          {translate('common.stack-trace')}
        </p>
        <CodeBlock
          language="text"
          maxHeight={384}
          content={activity.lastFailure.stackTrace}
          label={translate('common.stack-trace')}
          copyIconTitle={translate('common.copy-icon-title')}
          copySuccessIconTitle={translate('common.copy-success-icon-title')}
        />
      </div>
    {/if}
  </div>
{/snippet}

{#snippet failuresAccordion()}
  <Accordion
    title={activity.lastFailure?.stackTrace
      ? translate('workflows.last-failure-with-stack-trace')
      : translate('workflows.last-failure')}
    class="border-tertiary bg-background-primary"
  >
    {#snippet children(open)}
      {#if open}
        {@render failuresCodeBlock()}
      {/if}
    {/snippet}
  </Accordion>
{/snippet}

{#snippet nextRetry(timeDifference: string)}
  <div class="flex items-start gap-4">
    <p class="min-w-56 text-sm text-secondary">
      {translate('workflows.next-retry')}
    </p>
    <p class="flex w-full items-center gap-1 whitespace-pre-line">
      {$timestamp(activity.scheduledTime, { relativeLabel: '' })}
      <strong>({timeDifference})</strong>
    </p>
  </div>
{/snippet}

{#snippet attempts()}
  <div class="flex flex-wrap items-center gap-1">
    <BadgeCount
      value={activity.attempt ?? 0}
      total={formatMaximumAttempts(activity.maximumAttempts ?? null)}
    />
    {#if activity.maximumAttempts}
      <p class="ml-1 text-sm text-secondary">
        {formatAttemptsLeft(activity.maximumAttempts, activity.attempt ?? 0)} remaining
      </p>
    {/if}
  </div>
{/snippet}
