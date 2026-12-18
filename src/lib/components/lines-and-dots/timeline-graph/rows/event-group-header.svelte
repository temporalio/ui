<script lang="ts">
  import PayloadSummary from '$lib/components/payload/payload-summary.svelte';
  import type { I18nKey } from '$lib/i18n';
  import { translate } from '$lib/i18n/translate';
  import { Badge, type BadgeColorScheme } from '$lib/io/badge';
  import { Button } from '$lib/io/button';
  import { IconClock, IconClose } from '$lib/io/icon';
  import {
    summarizeLifecycleGroups,
    type TimelineEventGroup,
  } from '$lib/models/event-history/timeline-event-groups';
  import {
    type LazyGroup,
    materializeGroup,
  } from '$lib/services/grouped-event-buffer';
  import {
    formatDistanceAbbreviated,
    type ValidTime,
  } from '$lib/utilities/format-time';

  import {
    EVENT_GROUP_BORDER_WIDTH,
    EVENT_GROUP_HEADER_MIN_HEIGHT,
  } from '../constants';

  interface Props {
    group: TimelineEventGroup<LazyGroup>;
    left: number;
    top: number;
    width: number;
    pendingEndTime: ValidTime | undefined;
    onHeightChange: (height: number) => void;
    onClose: () => void;
  }

  let {
    group,
    left,
    top,
    width,
    pendingEndTime,
    onHeightChange,
    onClose,
  }: Props = $props();

  let headerElement = $state<HTMLDivElement | null>(null);

  export function focusCloseButton(): void {
    headerElement?.querySelector('button')?.focus();
  }

  $effect(() => {
    if (!headerElement) {
      return;
    }
    const observer = new ResizeObserver(([entry]) => {
      onHeightChange(
        Math.max(
          EVENT_GROUP_HEADER_MIN_HEIGHT,
          Math.ceil(entry.contentRect.height),
        ),
      );
    });
    observer.observe(headerElement);
    return () => {
      observer.disconnect();
      onHeightChange(EVENT_GROUP_HEADER_MIN_HEIGHT);
    };
  });

  const duration = $derived(
    formatDistanceAbbreviated({
      start: group.initialEvent.eventTime,
      end: group.isPending ? pendingEndTime : group.lastEvent.eventTime,
      includeMilliseconds: true,
    }),
  );

  type StatusBadge = {
    key: string;
    label: string;
    colorScheme: BadgeColorScheme;
  };

  const statusBadges = $derived.by(() => {
    const summary = summarizeLifecycleGroups(
      group.lifecycleGroups.map(materializeGroup),
    );
    const counts: {
      key: string;
      labelKey: I18nKey;
      count: number;
      colorScheme: BadgeColorScheme;
    }[] = [
      {
        key: 'failed',
        labelKey: 'workflows.event-group-failed-count',
        count: summary.failed,
        colorScheme: 'danger',
      },
      {
        key: 'timed-out',
        labelKey: 'workflows.event-group-timed-out-count',
        count: summary.timedOut,
        colorScheme: 'warning',
      },
      {
        key: 'retry',
        labelKey: 'workflows.event-group-retry-count',
        count: summary.retries,
        colorScheme: 'warning',
      },
      {
        key: 'terminated',
        labelKey: 'workflows.event-group-terminated-count',
        count: summary.terminated,
        colorScheme: 'danger',
      },
      {
        key: 'canceled',
        labelKey: 'workflows.event-group-canceled-count',
        count: summary.canceled,
        colorScheme: 'neutral',
      },
      {
        key: 'paused',
        labelKey: 'workflows.event-group-paused-count',
        count: summary.paused,
        colorScheme: 'warning',
      },
    ];
    return counts
      .filter(({ count }) => count > 0)
      .map(
        ({ key, labelKey, count, colorScheme }): StatusBadge => ({
          key,
          label: translate(labelKey, { count }),
          colorScheme,
        }),
      );
  });
</script>

<div
  data-testid="selected-event-group-header"
  bind:this={headerElement}
  class="absolute z-10 box-content flex min-w-0 items-start justify-between rounded-t-lg border-2 border-b-0 border-brand bg-surface-secondary text-sm"
  style:left="{left}px"
  style:top="{top}px"
  style:width="{width - 2 * EVENT_GROUP_BORDER_WIDTH}px"
  style:min-height="{EVENT_GROUP_HEADER_MIN_HEIGHT}px"
>
  <div
    class="flex min-h-8 min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1 px-2 py-1"
  >
    <PayloadSummary
      value={group.eventGroupLabel.label}
      fallback={group.displayName}
      class="min-w-0 max-w-full whitespace-normal break-words"
    />
    {#if duration}
      <span
        data-testid="selected-event-group-duration"
        class="flex shrink-0 items-center gap-1"
      >
        <IconClock />
        {duration}
      </span>
    {/if}
    {#each statusBadges as badge (badge.key)}
      <Badge
        text={badge.label}
        colorScheme={badge.colorScheme}
        class="shrink-0"
      />
    {/each}
    <span class="shrink-0 text-secondary">
      {translate('workflows.event-group-event-count', {
        count: group.eventCount,
      })}
    </span>
  </div>
  <Button
    data-testid="close-event-group"
    colorScheme="ghost"
    size="xs"
    class="m-1"
    TrailingIcon={IconClose}
    onclick={onClose}
  >
    {translate('common.close')}
  </Button>
</div>
