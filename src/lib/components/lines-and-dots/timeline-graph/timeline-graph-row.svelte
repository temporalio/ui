<script module lang="ts">
  import { cva } from 'class-variance-authority';

  import { WORKFLOW_ACTION_HOVER_CLASSES } from '../colors';

  // Module scope so the variant config is built once, not per mounted row.
  const groupHover = cva(['h-full w-full border-2'], {
    variants: {
      category: {
        ...WORKFLOW_ACTION_HOVER_CLASSES,
        update: 'border-blue-11 bg-indigo-11/80',
        other: 'border-neutral-5 bg-indigo-12/80',
        default: 'border-slate-blue-10 bg-slate-blue-11/80',
        'event-group': 'border-brand bg-alpha-indigo-30',
      },
    },
  });
</script>

<script lang="ts">
  import PayloadSummary from '$lib/components/payload/payload-summary.svelte';
  import Preview from '$lib/holocene/markdown-editor/preview.svelte';
  import { translate } from '$lib/i18n/translate';
  import type { EventGroup } from '$lib/models/event-groups/event-groups';
  import { isTimelineEventGroup } from '$lib/models/event-history/timeline-event-groups';
  import { setActiveGroup } from '$lib/stores/active-events';
  import { resolveSystemNexusEvent } from '$lib/system-nexus-endpoints';
  import {
    decodeLocalActivity,
    getLocalActivityMarkerEvent,
  } from '$lib/utilities/decode-local-activity';
  import type { ValidTime } from '$lib/utilities/format-time';
  import { getEventClassificationLabel } from '$lib/utilities/get-event-classification-label';
  import type { SummaryAttribute } from '$lib/utilities/get-single-attribute-for-event';
  import {
    isActivityTaskScheduledEvent,
    isActivityTaskStartedEvent,
  } from '$lib/utilities/is-event-type';

  import { dotBox, lineBox } from './primitives';
  import { type DotColors, dotColors, strokeColor } from '../colors';
  import { CategoryIcon, type TimelineIconName } from '../constants';
  import {
    EVENT_GROUP_CAP_HEIGHT,
    EVENT_GROUP_CAP_WIDTH,
    EVENT_GROUP_LINE_HEIGHT,
    GUTTER,
    RADIUS,
    ROW_HEIGHT,
  } from './constants';
  import { timelineTextPosition } from './timeline-positioning';

  type Props = {
    group: EventGroup;
    canvasWidth: number;
    project: (time: ValidTime | undefined | null) => number;
    readOnly: boolean;
    expanded?: boolean;
    onSelect?: (group: EventGroup) => void;
    // Reactive event count so the row recomputes on streamed appends (eventList
    // is mutated in place) and on pooled re-point.
    eventCount?: number;
  };

  let {
    group,
    canvasWidth,
    project,
    readOnly = false,
    expanded = false,
    onSelect,
    eventCount = 0,
  }: Props = $props();

  const MAX_ACTIVITY_SUMMARY_LENGTH = 120;

  const timelineWidth = $derived(canvasWidth - 2 * GUTTER);
  const eventGroup = $derived(isTimelineEventGroup(group) ? group : undefined);
  const pendingActivity = $derived(group?.pendingActivity);
  const summaryPrefix = $derived(
    !eventGroup && isActivityTaskScheduledEvent(group.initialEvent)
      ? group?.displayName
      : '',
  );

  // Reactive (not untrack) so a re-pointed pooled row relabels for its new group.
  const accessibleName = $derived(
    translate('events.row-accessible-name', {
      eventType: group.displayName,
      classification: getEventClassificationLabel(
        group.finalClassification || group.classification,
      ),
    }),
  );
  const pauseTime = $derived(
    pendingActivity && pendingActivity.pauseInfo?.pauseTime,
  );

  let decodedLocalActivity: SummaryAttribute | undefined =
    $state.raw(undefined);

  // Keyed on group (not onMount) so it re-runs on pooled re-point; reuses a
  // value already decoded onto the group, otherwise decodes once.
  $effect(() => {
    const currentGroup = group;
    decodedLocalActivity = currentGroup.decodedLocalActivity;
    if (currentGroup.category !== 'local-activity') return;
    if (currentGroup.decodedLocalActivity) return;

    const localActivityEvent = getLocalActivityMarkerEvent(currentGroup);
    if (!localActivityEvent) return;

    let cancelled = false;
    decodeLocalActivity(localActivityEvent)
      .then((decoded) => {
        if (cancelled || !decoded) return;
        currentGroup.decodedLocalActivity = decoded;
        decodedLocalActivity = decoded;
      })
      .catch((error) => {
        console.warn('Failed to decode local activity:', error);
      });
    return () => {
      cancelled = true;
    };
  });

  const getDistancePointsAndPositions = (
    timelineWidth: number,
    events: EventGroup['eventList'],
    count: number,
  ) => {
    // Loop to `count` (not events.map) to depend on eventCount without allocating.
    const points: number[] = [];
    if (eventGroup) {
      const start = Math.round(project(eventGroup.initialEvent.eventTime));
      const end = Math.round(project(eventGroup.lastEvent.eventTime));
      points.push(start, Math.max(end, start + RADIUS * 2));
    } else {
      const pointCount = Math.min(count, events.length);
      for (let idx = 0; idx < pointCount; idx++) {
        points.push(Math.round(project(events[idx].eventTime)));
      }
    }
    if (pauseTime) {
      points.push(Math.round(project(pauseTime)));
    }
    const { textAnchor, textPosition } = timelineTextPosition(
      points,
      ROW_HEIGHT / 2,
      timelineWidth,
      group.isPending,
    );
    return { points, textAnchor, textPosition };
  };

  const { points, textAnchor, textPosition } = $derived(
    getDistancePointsAndPositions(timelineWidth, group.eventList, eventCount),
  );

  const onClick = () => {
    if (readOnly) return;
    if (onSelect) {
      onSelect(group);
    } else {
      setActiveGroup(group);
    }
  };

  // Only activity groups carry an ActivityTaskStarted event; guard so other
  // categories don't scan their whole eventList every re-point for nothing.
  const activityTaskScheduled = $derived(
    group.category === 'activity'
      ? group.eventList.find(isActivityTaskStartedEvent)
      : undefined,
  );
  const retryAttempt = $derived(
    activityTaskScheduled?.attributes?.attempt ?? 0,
  );
  const retried = $derived(retryAttempt > 1);

  const effectiveCategory = $derived(
    resolveSystemNexusEvent(group.initialEvent)?.timelineCategory ??
      group.category,
  );

  const lineColor = $derived(
    eventGroup
      ? strokeColor({ category: 'event-group' })
      : strokeColor({
          category: effectiveCategory,
          classification: group.lastEvent.classification,
        }),
  );
  const showRetryGradient = $derived(
    retried && group.lastEvent.classification === 'Completed',
  );
  const scheduling = $derived(group.lastEvent.classification === 'Completed');

  const pendingLineColor = $derived(
    strokeColor({
      category: pendingActivity
        ? (pendingActivity.attempt ?? 0) > 1
          ? 'retry'
          : 'pending'
        : effectiveCategory,
      classification: group.lastEvent.classification,
    }),
  );

  // The button spans just the dots + connectors; its coords are button-local
  // (offset by spanLeft). Hover/focus highlight is CSS-only (no JS state).
  const HALO = RADIUS * 1.5;
  // Highlight corner radius, concentric with the dots' rounded corners.
  const highlightRadius = RADIUS * 0.8;
  const spanLeft = $derived(points[0] - HALO);
  const eventGroupEnd = $derived(
    group.isPending ? canvasWidth - GUTTER : points[points.length - 1],
  );
  const spanWidth = $derived(
    eventGroup
      ? eventGroupEnd - points[0] + HALO * 2
      : (group.isPending && canvasWidth - points[0] - HALO) ||
          (points.length >= 2
            ? points[points.length - 1] - points[0] + RADIUS * 3
            : RADIUS * 3),
  );
  const spanCy = HALO; // button-local vertical center
  const labelMaxWidth = $derived(
    Math.max(
      0,
      textAnchor === 'end'
        ? textPosition[0] - GUTTER
        : canvasWidth - GUTTER - textPosition[0],
    ),
  );
</script>

{#snippet summary(value: string)}
  {#if group?.userMetadata?.summary}
    <Preview
      content={value}
      fill={false}
      fitContent
      inline
      maxLength={summaryPrefix ? MAX_ACTIVITY_SUMMARY_LENGTH : undefined}
      minHeight={0}
      overrideTheme="primary"
      title={translate('workflows.summary')}
    />
  {:else}
    {value}
  {/if}
{/snippet}

<!-- lines/dots are inline snippets, not child components — plain divs, no
     per-element instances. -->
{#snippet connector(
  leftX: number,
  rightX: number,
  color: string,
  opts: {
    dashed?: boolean;
    animate?: boolean;
    gradient?: boolean;
    dim?: number;
    thin?: boolean;
  },
)}
  {@const bounds = lineBox([leftX, spanCy], [rightX, spanCy])}
  {@const lineHeight = opts.thin ? EVENT_GROUP_LINE_HEIGHT : bounds.height}
  <div
    class="tl-line absolute"
    class:tl-line--gradient={opts.gradient}
    class:tl-line--dashed={opts.dashed}
    class:tl-line--animate={opts.animate}
    class:tl-line--square={opts.thin}
    style:left="{bounds.left}px"
    style:top="{bounds.top + (bounds.height - lineHeight) / 2}px"
    style:width="{bounds.width}px"
    style:height="{lineHeight}px"
    style:--tl-line-color={color}
    style:opacity={opts.dim || null}
  ></div>
{/snippet}

{#snippet dot(
  pointX: number,
  colors: DotColors,
  icon: TimelineIconName | undefined,
)}
  {@const bounds = dotBox(pointX, spanCy)}
  <!-- transform (not left/top) so streaming/live reprojection composites the dot
       instead of triggering layout; anchored at 0,0 by left-0 top-0. -->
  <div
    class="absolute left-0 top-0 h-[var(--dot)] w-[var(--dot)] rounded-[var(--dot-r)] border-2 border-solid"
    style:transform="translate({bounds.left}px, {bounds.top}px)"
    style:border-color={colors.stroke}
    style:background={colors.fill}
  >
    {#if icon}
      <svg
        class="absolute left-1/2 top-1/2 h-[var(--dot-icon)] w-[var(--dot-icon)] -translate-x-1/2 -translate-y-1/2 text-black"
        viewBox="0 0 16 16"
      >
        <use href="#ti-{icon}" />
      </svg>
    {/if}
  </div>
{/snippet}

{#snippet cap(pointX: number, color: string)}
  <div
    class="absolute"
    style:left="{pointX - EVENT_GROUP_CAP_WIDTH / 2}px"
    style:top="{spanCy - EVENT_GROUP_CAP_HEIGHT / 2}px"
    style:width="{EVENT_GROUP_CAP_WIDTH}px"
    style:height="{EVENT_GROUP_CAP_HEIGHT}px"
    style:background-color={color}
  ></div>
{/snippet}

<div class="absolute inset-0">
  <button
    id={eventGroup ? eventGroup.id : undefined}
    type="button"
    class="event"
    aria-label={eventGroup ? undefined : accessibleName}
    aria-expanded={eventGroup ? expanded : undefined}
    disabled={readOnly}
    style:left="{spanLeft}px"
    style:top="{ROW_HEIGHT / 2 - HALO}px"
    style:width="{spanWidth}px"
    style:height="{RADIUS * 3}px"
    onclick={onClick}
  >
    <div
      class="highlight {groupHover({
        category: eventGroup ? 'event-group' : effectiveCategory,
      })}"
      style:border-radius="{highlightRadius}px"
    ></div>
    {#if eventGroup}
      {@const startX = points[0] - spanLeft}
      {@const endX = eventGroupEnd - spanLeft}
      {@render connector(startX, endX, lineColor, {
        thin: true,
        dashed: group.isPending,
        animate: group.isPending,
      })}
      {@render cap(startX, lineColor)}
      {#if !group.isPending}
        {@render cap(endX, lineColor)}
      {/if}
    {:else}
      {#each points as pointX, index (index)}
        {@const localX = pointX - spanLeft}
        {@const nextPoint = points[index + 1]}
        {#if nextPoint}
          {@render connector(localX, nextPoint - spanLeft, lineColor, {
            gradient: showRetryGradient,
            dim: scheduling && index === 0 ? 0.35 : undefined,
          })}
        {/if}
        {#if !nextPoint && group.isPending && !pauseTime}
          {@render connector(
            localX,
            canvasWidth - GUTTER - spanLeft,
            pendingLineColor,
            {
              dashed: true,
              animate: true,
            },
          )}
          {@render dot(
            localX,
            dotColors(group.lastEvent.classification),
            'retry',
          )}
        {/if}
        {@render dot(
          localX,
          dotColors(group.eventList[index]?.classification),
          pauseTime && index !== 0
            ? 'pause'
            : decodedLocalActivity
              ? CategoryIcon['local-activity'].name
              : CategoryIcon[effectiveCategory].name,
        )}
      {/each}
    {/if}
    <!-- Inside the button so hovering/clicking the label hits the same target;
         positioned button-local (offset by spanLeft), may overflow the box. -->
    <PayloadSummary
      value={eventGroup
        ? eventGroup.eventGroupLabel.label
        : group?.userMetadata?.summary}
      prefix={summaryPrefix}
      fallback={decodedLocalActivity
        ? translate('events.category.local-activity')
        : group?.displayName}
    >
      {#snippet children(decodedValue)}
        {@const iconName =
          (pendingActivity && !pendingActivity.paused) || retried
            ? 'retry'
            : undefined}
        <div
          class="pointer-events-auto absolute flex w-max select-none items-center gap-1 whitespace-nowrap text-[14px] leading-none {textAnchor ===
          'end'
            ? '-translate-x-full -translate-y-1/2 flex-row-reverse'
            : '-translate-y-1/2'}"
          style:left="{textPosition[0] - spanLeft}px"
          style:top="{spanCy}px"
          style:max-width="{labelMaxWidth}px"
        >
          <span
            class="inline-flex min-h-[var(--dot)] min-w-0 max-w-full items-center overflow-hidden rounded-full bg-surface-primary px-1.5 text-current"
          >
            {#if iconName}
              <svg class="h-[14px] w-[20px] text-current" viewBox="0 0 16 16">
                <use href="#ti-{iconName}" />
              </svg>
            {/if}
            {#if pendingActivity}
              {translate('workflows.attempt')}
              {pendingActivity.attempt} / {pendingActivity.maximumAttempts ||
                '∞'}
              •&nbsp;{@render summary(decodedValue)}
            {:else if retried}
              {retryAttempt} •&nbsp; {@render summary(decodedValue)}
            {:else if eventGroup}
              <span class="min-w-0 truncate">{decodedValue}</span>
              <span class="ml-1 shrink-0 whitespace-nowrap text-secondary">
                {translate('workflows.event-group-event-count', {
                  count: eventGroup.eventCount,
                })}
              </span>
            {:else if decodedLocalActivity}
              {decodedLocalActivity.value}
            {:else}
              {@render summary(decodedValue)}
            {/if}
          </span>
        </div>
      {/snippet}
    </PayloadSummary>
  </button>
</div>

<style lang="postcss">
  .event {
    position: absolute;
    margin: 0;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: pointer;
    outline: none;

    /* .rows is pointer-events:none; opt back in so the dots/label are clickable. */
    pointer-events: auto;
  }

  .event:disabled {
    cursor: default;
  }

  .highlight {
    position: absolute;
    inset: 0;
    opacity: 0;
    pointer-events: none;
  }

  .event:not(:disabled):hover .highlight,
  .event:not(:disabled):focus-visible .highlight {
    opacity: 1;
  }
</style>
