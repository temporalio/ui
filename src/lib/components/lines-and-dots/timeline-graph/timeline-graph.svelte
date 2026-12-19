<script lang="ts">
  import { type Snippet, tick, untrack } from 'svelte';
  import { twMerge } from 'tailwind-merge';

  import {
    dotColors,
    getStatusStrokeColor,
  } from '$lib/components/lines-and-dots/colors';
  import PayloadSummary from '$lib/components/payload/payload-summary.svelte';
  import { timestamp } from '$lib/components/timestamp.svelte';
  import type { I18nKey } from '$lib/i18n';
  import { translate } from '$lib/i18n/translate';
  import { Badge, type BadgeColorScheme } from '$lib/io/badge';
  import { Button } from '$lib/io/button';
  import { IconClock, IconClose } from '$lib/io/icon';
  import type { EventGroup } from '$lib/models/event-groups/event-groups';
  import {
    isTimelineEventGroup,
    summarizeLifecycleGroups,
    type TimelineEventGroup,
  } from '$lib/models/event-history/timeline-event-groups';
  import {
    type LazyGroup,
    materializeGroup,
  } from '$lib/services/grouped-event-buffer';
  import type { ExecutionHistory } from '$lib/services/grouped-event-buffer.svelte';
  import type { PendingActivity } from '$lib/types/events';
  import type {
    WorkflowExecution,
    WorkflowExecutionIdentity,
  } from '$lib/types/workflows';
  import { isWorkflowDelayed } from '$lib/utilities/delayed-workflows';
  import {
    formatDistanceAbbreviated,
    type ValidTime,
    validTimeToDate,
  } from '$lib/utilities/format-time';
  import { isFailedOrPendingGroup } from '$lib/utilities/get-failed-or-pending';
  import { getWorkflowLatestTime } from '$lib/utilities/workflow-time-skipping';

  import EndTimeInterval from '../end-time-interval.svelte';
  import {
    EVENT_GROUP_BORDER_WIDTH,
    EVENT_GROUP_FOOTER_SPACING,
    EVENT_GROUP_HEADER_MIN_HEIGHT,
    EVENT_GROUP_HEADER_SPACING,
    EVENT_GROUP_INSET,
    EVENT_GROUP_ROW_OVERFLOW,
    GUTTER,
    RADIUS,
    ROW_HEIGHT,
  } from './constants';
  import {
    getDescStart,
    getPendingBlockY,
    getRowY,
    getTotalForY,
    removePanelGapFromBand,
  } from './timeline-positioning';
  import {
    assignTimelineRowPool,
    type TimelineRowSlot,
  } from './timeline-row-pool';

  import GroupDetailsRow from './group-details-row.svelte';
  import TimelineAxis from './timeline-axis.svelte';
  import TimelineCollapsedLayer from './timeline-collapsed-layer.svelte';
  import TimelineGraphRow from './timeline-graph-row.svelte';
  import TimelineIconDefs from './timeline-icon-defs.svelte';
  import { TimelineScale } from './timeline-scale.svelte';
  import { Timeline } from './timeline.svelte';
  import { Viewport } from './viewport.svelte';
  import WorkflowRow from './workflow-row.svelte';

  interface Props {
    namespace: string;
    workflow: WorkflowExecution;
    history: ExecutionHistory;
    collapseIdleTime?: boolean;
    failedOrPendingOnly?: boolean;
    activityActions?: Snippet<[PendingActivity]>;
    // Filtering, sorting and segment layout need no EventGroup, so only the
    // pooled rows below materialize one.
    lazyGroups: LazyGroup[];
    latestEventTimeMs?: number;
    scaleGroups?: LazyGroup[];
    selectedEventGroup?: TimelineEventGroup<LazyGroup>;
    onSelectEventGroup?: (group: TimelineEventGroup) => void;
    onCloseEventGroup?: () => void;
    readOnly?: boolean;
    error?: boolean;
    reverseSort?: boolean;
    loading?: boolean;
    showLoadingRows?: boolean;
    totalExpectedEvents?: number;
    descMinId?: number;
    panelHeight?: number;
    activeGroupId?: string;
    onTimelineInit?: (timeline: Timeline) => void;
  }

  let {
    namespace,
    workflow,
    history,
    collapseIdleTime = false,
    failedOrPendingOnly = false,
    activityActions,
    lazyGroups,
    latestEventTimeMs,
    scaleGroups,
    selectedEventGroup,
    onSelectEventGroup,
    onCloseEventGroup,
    readOnly = false,
    error = false,
    reverseSort = false,
    loading = false,
    showLoadingRows = true,
    totalExpectedEvents = 0,
    descMinId = 0,
    panelHeight = $bindable(0),
    activeGroupId = $bindable(),
    onTimelineInit,
  }: Props = $props();

  const workflowExecutionIdentity: WorkflowExecutionIdentity = $derived({
    namespace,
    workflowId: workflow.id,
    runId: workflow.runId,
  });

  const closeGroup = () => {
    panelHeight = 0;
    activeGroupId = undefined;
  };

  const DOT_STROKE = 2; // dot border
  // Dot geometry, published as CSS vars on .canvas (consumed by every row's dot).
  const dotSize = 2 * RADIUS + DOT_STROKE;
  const dotRadius = RADIUS * 0.3 + DOT_STROKE / 2;
  // Icon size is a ratio of the dot's padding box (dotSize minus the border-2
  // the rows hardcode), snapped to an even px.
  const DOT_ICON_RATIO = 0.75;
  const dotIconSize =
    2 * Math.round(((dotSize - 2 * DOT_STROKE) * DOT_ICON_RATIO) / 2);
  const completedColor = getStatusStrokeColor('Completed');
  const failedColor = dotColors('Failed').fill;

  let canvasWidth = $state(0);

  // Width via ResizeObserver, not bind:clientWidth: the latter reads clientWidth
  // in every reactive flush, forcing a full sync layout of the tall canvas.
  // contentRect.width is already computed; RAF-debounced to avoid width↔render loops.
  let containerEl = $state<HTMLDivElement | null>(null);

  $effect(() => {
    if (!containerEl) return;
    let isFirst = true;
    let rafId: ReturnType<typeof requestAnimationFrame>;
    const observer = new ResizeObserver((entries) => {
      const width = Math.round(entries[0].contentRect.width);
      if (isFirst) {
        isFirst = false;
        canvasWidth = width;
      } else {
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
          canvasWidth = width;
        });
      }
    });
    observer.observe(containerEl);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(rafId);
    };
  });

  const timelineWidth = $derived(canvasWidth - 2 * GUTTER);
  const eventGroupLeft = GUTTER - EVENT_GROUP_INSET;
  const eventGroupWidth = $derived(timelineWidth + 2 * EVENT_GROUP_INSET);

  let currentTime = $state(
    untrack(() =>
      getWorkflowLatestTime(workflow, Date.now(), latestEventTimeMs),
    ),
  );

  const timeline = new Timeline({
    getFullEventHistory: () => history.events,
    getWorkflow: () => workflow,
    getLazyGroups: () => scaleGroups ?? lazyGroups,
    getCurrentTimeMs: () => currentTime,
    getLoading: () => loading,
    getShouldCollapseByDefault: () => collapseIdleTime,
  });

  const viewport = new Viewport({ startTimeMs: 0, endTimeMs: 0 });
  const scale = new TimelineScale({ timeline, viewport });

  $effect(() => {
    onTimelineInit?.(timeline);
  });

  $effect(() => {
    viewport.setSize(timelineWidth, 0);
  });

  const projectX = (time: ValidTime | undefined | null): number => {
    if (!time) return GUTTER;
    return scale.project(validTimeToDate(time).getTime()) + GUTTER;
  };

  const toggleSegment = (segmentKey: string) => {
    const segment = timeline.collapsibleSegments.find(
      (candidate) => candidate.timespan.key === segmentKey,
    );
    if (segment) {
      timeline.toggleTimeSegment(segment);
    }
  };

  const filteredLazyGroups = $derived(
    failedOrPendingOnly
      ? lazyGroups.filter(
          (group) =>
            isTimelineEventGroup(group) || isFailedOrPendingGroup(group),
        )
      : lazyGroups,
  );

  // Unfetched skeleton rows. totalExpectedEvents is already a density-adjusted
  // group count, so subtracting the loaded count is correct.
  const pendingGroupCount = $derived.by(() => {
    if (!loading || !showLoadingRows) return 0;
    if (!totalExpectedEvents) {
      return filteredLazyGroups.length === 0 ? 50 : 0;
    }
    return Math.max(0, totalExpectedEvents - filteredLazyGroups.length);
  });

  // Rows mounted beyond the viewport, so edge rows survive small scrolls and
  // direction reversals and are ready ahead of a fast fling.
  const OVERSCAN = 12;

  // Closed-form inverse of getRowY (both cursor segments are linear) → the
  // [start, end) row-index range to mount for a given visible band.
  // Called once per window recompute (~once per frame), not per row — the object
  // param is free here and keeps the many args readable at the call site.
  function getWindowBounds({
    bandTop,
    bandHeight,
    total,
    overscan,
    reverseSort,
    descStart,
    pendingCount,
    totalForY,
  }: {
    bandTop: number;
    bandHeight: number;
    total: number;
    overscan: number;
    reverseSort: boolean;
    descStart: number;
    pendingCount: number;
    totalForY: number;
  }): [number, number] {
    if (total === 0 || !bandHeight) {
      const cap = Math.min(total, 100);
      return reverseSort ? [Math.max(0, total - cap), total] : [0, cap];
    }
    const yMin = bandTop - overscan * ROW_HEIGHT;
    const yMax = bandTop + bandHeight + overscan * ROW_HEIGHT;
    let start = total;
    let end = 0;
    if (!reverseSort) {
      // Segment 1 [0, descStart): y = (i+2)*ROW_HEIGHT
      const seg1Start = Math.max(0, Math.ceil(yMin / ROW_HEIGHT - 2));
      const seg1End = Math.min(
        descStart,
        Math.floor(yMax / ROW_HEIGHT - 2) + 1,
      );
      if (seg1Start < seg1End) {
        start = Math.min(start, seg1Start);
        end = Math.max(end, seg1End);
      }
      // Segment 2 [descStart, N): y = (i+2+pendingCount)*ROW_HEIGHT
      const seg2Start = Math.max(
        descStart,
        Math.ceil(yMin / ROW_HEIGHT - 2 - pendingCount),
      );
      const seg2End = Math.min(
        total,
        Math.floor(yMax / ROW_HEIGHT - 2 - pendingCount) + 1,
      );
      if (seg2Start < seg2End) {
        start = Math.min(start, seg2Start);
        end = Math.max(end, seg2End);
      }
    } else {
      // Segment 1 [0, descStart): i = totalForY+1 - y/ROW_HEIGHT
      const seg1Start = Math.max(
        0,
        Math.ceil(totalForY + 1 - yMax / ROW_HEIGHT),
      );
      const seg1End = Math.min(
        descStart,
        Math.floor(totalForY + 1 - yMin / ROW_HEIGHT) + 1,
      );
      if (seg1Start < seg1End) {
        start = Math.min(start, seg1Start);
        end = Math.max(end, seg1End);
      }
      // Segment 2 [descStart, N): i = totalForY+1-pendingCount - y/ROW_HEIGHT
      const seg2Start = Math.max(
        descStart,
        Math.ceil(totalForY + 1 - pendingCount - yMax / ROW_HEIGHT),
      );
      const seg2End = Math.min(
        total,
        Math.floor(totalForY + 1 - pendingCount - yMin / ROW_HEIGHT) + 1,
      );
      if (seg2Start < seg2End) {
        start = Math.min(start, seg2Start);
        end = Math.max(end, seg2End);
      }
    }
    return start >= end ? [0, 0] : [start, end];
  }

  const firstStartTime = $derived.by(() => {
    const firstEventTime = history.events[0]?.eventTime;

    if (!firstEventTime) {
      return workflow.executionTime;
    }

    return firstEventTime < workflow.executionTime
      ? firstEventTime
      : workflow.executionTime;
  });

  const startTime = $derived(
    (!isWorkflowDelayed(workflow) && firstStartTime) || workflow.startTime,
  );

  const groupIndexMap = $derived(
    new Map(filteredLazyGroups.map((g, i) => [g.id, i])),
  );

  const activeIdx = $derived(
    activeGroupId ? (groupIndexMap.get(activeGroupId) ?? -1) : -1,
  );

  // Materialized here rather than inline in the template: a GroupRecord keeps
  // the same identity for the life of the run, so a derived over the lazy group
  // alone never invalidates and the open panel would keep the EventGroup it was
  // built with, missing later pending-metadata changes.
  const activeGroup = $derived(
    activeIdx >= 0 && filteredLazyGroups[activeIdx]
      ? history.materializeGroup(filteredLazyGroups[activeIdx])
      : undefined,
  );

  $effect.pre(() => {
    if (activeIdx < 0) closeGroup();
  });

  // Open detail panel pushes rows below the active one down by panelHeight.
  // reverseSort flips "below" to i < activeIdx.
  function shiftFor(i: number): number {
    if (activeIdx < 0 || panelHeight === 0) return 0;
    const shifted = reverseSort ? i < activeIdx : i > activeIdx;
    return shifted ? panelHeight : 0;
  }

  let eventGroupHeaderEl = $state<HTMLDivElement | null>(null);
  let eventGroupHeaderHeight = $state(EVENT_GROUP_HEADER_MIN_HEIGHT);

  const hasSelectedEventGroup = $derived(Boolean(selectedEventGroup));

  $effect(() => {
    if (!hasSelectedEventGroup || !eventGroupHeaderEl) {
      eventGroupHeaderHeight = EVENT_GROUP_HEADER_MIN_HEIGHT;
      return;
    }

    const observer = new ResizeObserver(([entry]) => {
      eventGroupHeaderHeight = Math.max(
        EVENT_GROUP_HEADER_MIN_HEIGHT,
        Math.ceil(entry.contentRect.height),
      );
    });
    observer.observe(eventGroupHeaderEl);
    return () => observer.disconnect();
  });

  const eventGroupHeaderIndex = $derived(
    selectedEventGroup ? (groupIndexMap.get(selectedEventGroup.id) ?? -1) : -1,
  );

  const eventGroupBottomIndex = $derived.by(() => {
    if (!selectedEventGroup || eventGroupHeaderIndex < 0) return -1;
    let bottomIndex = eventGroupHeaderIndex;
    for (const lifecycleGroup of selectedEventGroup.lifecycleGroups) {
      const index = groupIndexMap.get(lifecycleGroup.id);
      if (index === undefined) continue;
      if (reverseSort ? index < bottomIndex : index > bottomIndex) {
        bottomIndex = index;
      }
    }
    return bottomIndex;
  });

  const eventGroupExpansionHeight = $derived(
    eventGroupHeaderIndex >= 0
      ? EVENT_GROUP_ROW_OVERFLOW +
          eventGroupHeaderHeight +
          EVENT_GROUP_HEADER_SPACING
      : 0,
  );

  const windowOverscan = $derived(
    OVERSCAN +
      (eventGroupHeaderIndex >= 0
        ? Math.ceil(
            (eventGroupExpansionHeight + EVENT_GROUP_FOOTER_SPACING) /
              ROW_HEIGHT,
          )
        : 0),
  );

  const isBelow = (i: number, index: number): boolean =>
    index >= 0 && (reverseSort ? i < index : i > index);

  function eventGroupShiftFor(i: number): number {
    return (
      (isBelow(i, eventGroupHeaderIndex) ? eventGroupExpansionHeight : 0) +
      (isBelow(i, eventGroupBottomIndex) ? EVENT_GROUP_FOOTER_SPACING : 0)
    );
  }

  function rowShiftFor(i: number): number {
    return shiftFor(i) + eventGroupShiftFor(i);
  }

  const descStart = $derived(
    getDescStart(filteredLazyGroups, descMinId, loading, pendingGroupCount),
  );

  const totalForY = $derived(
    getTotalForY(filteredLazyGroups.length, pendingGroupCount, descStart),
  );

  const activePanelY = $derived(
    activeIdx >= 0
      ? getRowY(activeIdx, {
          descStart,
          pendingGroupCount,
          totalForY,
          reverseSort,
        }) +
          eventGroupShiftFor(activeIdx) +
          1.33 * RADIUS
      : null,
  );

  // Full drawn height (rows + axis + detail panel). The container is this tall and
  // scrolls with the page.
  const timelineHeight = $derived(
    Math.max(
      ROW_HEIGHT * (filteredLazyGroups.length + pendingGroupCount + 2),
      120,
    ) +
      panelHeight +
      (eventGroupHeaderIndex >= 0
        ? eventGroupExpansionHeight + EVENT_GROUP_FOOTER_SPACING
        : 0),
  );
  const AXIS_LABEL_ZONE = 150;
  const svgHeight = $derived(timelineHeight + AXIS_LABEL_ZONE);

  // ── Scroll-driven virtualization ────────────────────────────────────────────
  // Each frame we read the container's offset within its scroll parent to get the
  // visible pixel band, which getWindowBounds turns into a row range. Not
  // IntersectionObserver: the browser drops IO callbacks during fast scroll, so
  // the window trailed the viewport and rows blanked until it settled.
  let visibleBand = $state.raw<[number, number] | null>(null);

  // Visible pixel band, used to window full-height overlays (the collapsed-idle
  // zigzag) so they don't rasterize the entire tens-of-thousands-px canvas.
  const layerBandTop = $derived(visibleBand ? visibleBand[0] : 0);
  const layerBandHeight = $derived(
    visibleBand ? visibleBand[1] - visibleBand[0] : timelineHeight,
  );

  const rowWindowBand = $derived.by(() => {
    const band = visibleBand;
    return removePanelGapFromBand({
      bandTop: band ? band[0] : 0,
      bandHeight: band ? band[1] - band[0] : Math.min(svgHeight, 1000),
      panelHeight,
      panelTop: activePanelY,
    });
  });

  let scroller: HTMLElement | null = null;
  let bandRafId: ReturnType<typeof requestAnimationFrame> | undefined;
  let lastTop = NaN;
  let lastHeight = NaN;
  let stableFrames = 0;
  const STABLE_FRAMES = 8; // still frames before the sampling loop idles out

  // Self-driven rAF loop, not a per-scroll-event measure: a wheel fling fires
  // `wheel` but coalesces `scroll`, so an event-driven measure goes stale mid-fling.
  function sampleBand() {
    bandRafId = undefined;
    if (!containerEl) return;
    const elTop = containerEl.getBoundingClientRect().top;
    const viewTop = scroller ? scroller.getBoundingClientRect().top : 0;
    const viewHeight = scroller ? scroller.clientHeight : window.innerHeight;
    const top = viewTop - elTop; // container-local top of the visible area

    if (top !== lastTop || viewHeight !== lastHeight) {
      lastTop = top;
      lastHeight = viewHeight;
      stableFrames = 0;
      visibleBand = [top, top + viewHeight];
    } else {
      stableFrames++;
    }

    // Loop while moving; idle out once still. pokeSampler restarts it on activity.
    if (stableFrames < STABLE_FRAMES) {
      bandRafId = requestAnimationFrame(sampleBand);
    }
  }

  function pokeSampler() {
    stableFrames = 0;
    if (bandRafId === undefined) {
      bandRafId = requestAnimationFrame(sampleBand);
    }
  }

  function findScrollParent(node: HTMLElement): HTMLElement | null {
    let el = node.parentElement;
    while (el) {
      const overflowY = getComputedStyle(el).overflowY;
      if (overflowY === 'auto' || overflowY === 'scroll') return el;
      el = el.parentElement;
    }
    return null;
  }

  $effect(() => {
    if (!containerEl) return;
    scroller = findScrollParent(containerEl);
    lastTop = NaN;
    lastHeight = NaN;
    stableFrames = 0;
    sampleBand();
    const target: HTMLElement | Window = scroller ?? window;
    const opts = { passive: true };
    // wheel/touchmove cover flings where `scroll` events are throttled.
    target.addEventListener('scroll', pokeSampler, opts);
    target.addEventListener('wheel', pokeSampler, opts);
    target.addEventListener('touchmove', pokeSampler, opts);
    window.addEventListener('resize', pokeSampler, opts);
    return () => {
      target.removeEventListener('scroll', pokeSampler);
      target.removeEventListener('wheel', pokeSampler);
      target.removeEventListener('touchmove', pokeSampler);
      window.removeEventListener('resize', pokeSampler);
      if (bandRafId !== undefined) cancelAnimationFrame(bandRafId);
    };
  });

  const [windowStart, windowEnd] = $derived.by(() => {
    return getWindowBounds({
      bandTop: rowWindowBand.bandTop,
      bandHeight: rowWindowBand.bandHeight,
      total: filteredLazyGroups.length,
      overscan: windowOverscan,
      reverseSort,
      descStart,
      pendingCount: pendingGroupCount,
      totalForY,
    });
  });

  // ── Row pool ────────────────────────────────────────────────────────────────
  // Fixed-size set of slots reused across scroll (vs a keyed each that creates/
  // destroys rows as the window slides). Slots keep their DOM + instance and just
  // re-point to a new group — avoids the mount churn that caused major-GC pauses.
  const POOL_SLACK = 4;
  const poolSize = $derived.by(() => {
    return (
      Math.ceil(rowWindowBand.bandHeight / ROW_HEIGHT) +
      2 * windowOverscan +
      POOL_SLACK
    );
  });

  // Reuse the prior slot object when nothing changed, or every row re-renders.
  // Version counts as changed: a lazy group's identity is stable for the whole
  // run, so identity alone would miss a group that gained an event.
  let prevSlots: (TimelineRowSlot<LazyGroup> | null)[] = [];
  const pool = $derived.by(() => {
    const slots = assignTimelineRowPool({
      groups: filteredLazyGroups,
      poolSize,
      previousSlots: prevSlots,
      windowEnd,
      windowStart,
    });
    prevSlots = slots;
    return slots;
  });

  const getY = $derived.by(
    () =>
      (i: number): number =>
        getRowY(i, {
          descStart,
          pendingGroupCount,
          totalForY,
          reverseSort,
        }),
  );

  const eventGroupBounds = $derived.by(() => {
    if (!selectedEventGroup || eventGroupHeaderIndex < 0) return undefined;

    const headerTop =
      getY(eventGroupHeaderIndex) +
      shiftFor(eventGroupHeaderIndex) +
      ROW_HEIGHT / 2 +
      EVENT_GROUP_ROW_OVERFLOW;
    let bottom = headerTop + eventGroupHeaderHeight;
    if (eventGroupBottomIndex !== eventGroupHeaderIndex) {
      bottom = Math.max(
        bottom,
        getY(eventGroupBottomIndex) +
          rowShiftFor(eventGroupBottomIndex) +
          ROW_HEIGHT / 2 +
          4,
      );
    }
    if (
      activePanelY !== null &&
      panelHeight > 0 &&
      isBelow(activeIdx, eventGroupHeaderIndex) &&
      !isBelow(activeIdx, eventGroupBottomIndex)
    ) {
      bottom = Math.max(bottom, activePanelY + panelHeight + 4);
    }

    return {
      headerTop,
      outlineTop: headerTop + eventGroupHeaderHeight,
      outlineHeight: Math.max(0, bottom - headerTop - eventGroupHeaderHeight),
    };
  });

  const selectGroup = async (group: EventGroup) => {
    if (!isTimelineEventGroup(group)) {
      panelHeight = 0;
      activeGroupId = activeGroupId === group.id ? undefined : group.id;
      return;
    }
    closeGroup();
    onSelectEventGroup?.(group);
    await tick();
    if (selectedEventGroup?.id === group.id) {
      eventGroupHeaderEl?.querySelector('button')?.focus();
    }
  };

  const closeEventGroup = async () => {
    const groupId = selectedEventGroup?.id;
    closeGroup();
    onCloseEventGroup?.();
    await tick();
    if (groupId) document.getElementById(groupId)?.focus();
  };

  type EventGroupStatusBadge = {
    key: string;
    label: string;
    colorScheme: BadgeColorScheme;
  };

  const eventGroupStatusBadges = $derived.by(() => {
    if (!selectedEventGroup) return [];
    const summary = summarizeLifecycleGroups(
      selectedEventGroup.lifecycleGroups.map(materializeGroup),
    );

    const badges: EventGroupStatusBadge[] = [];
    const addBadge = (
      key: string,
      labelKey: I18nKey,
      count: number,
      colorScheme: BadgeColorScheme,
    ) => {
      if (!count) return;
      badges.push({
        key,
        label: translate(labelKey, { count }),
        colorScheme,
      });
    };
    addBadge(
      'failed',
      'workflows.event-group-failed-count',
      summary.failed,
      'danger',
    );
    addBadge(
      'timed-out',
      'workflows.event-group-timed-out-count',
      summary.timedOut,
      'warning',
    );
    addBadge(
      'retry',
      'workflows.event-group-retry-count',
      summary.retries,
      'warning',
    );
    addBadge(
      'terminated',
      'workflows.event-group-terminated-count',
      summary.terminated,
      'danger',
    );
    addBadge(
      'canceled',
      'workflows.event-group-canceled-count',
      summary.canceled,
      'neutral',
    );
    addBadge(
      'paused',
      'workflows.event-group-paused-count',
      summary.paused,
      'warning',
    );
    return badges;
  });

  // Border rails span the full timeline height so they meet the bottom axis.
  const lineTop = 0;
  const lineBottom = $derived(timelineHeight);
</script>

<div
  id="event-history-timeline-graph"
  class={twMerge(
    'relative isolate overflow-hidden rounded-lg border border-primary bg-surface-primary',
    error && 'bg-surface-danger',
  )}
  style:height="{svgHeight}px"
  bind:this={containerEl}
>
  <EndTimeInterval {workflow} {startTime} {latestEventTimeMs} bind:currentTime>
    {#snippet children({ endTime })}
      <div
        class="pointer-events-none sticky top-[120px]"
        class:invisible={activeIdx >= 0}
      >
        <div class="flex w-full justify-between text-xs">
          <p class="w-60 -translate-x-24 rotate-90">
            {$timestamp(startTime, { format: 'short' })}
          </p>
          <p class="w-60 translate-x-24 rotate-90">
            {$timestamp(endTime, { format: 'short' })}
          </p>
        </div>
      </div>
      <!-- Tall scrolled layer; rows/lines/dots are absolutely-positioned divs,
         only the windowed slots exist in the DOM. -->
      <div
        class="canvas"
        style:width="{canvasWidth}px"
        style:height="{svgHeight}px"
        style:--dot="{dotSize}px"
        style:--dot-r="{dotRadius}px"
        style:--dot-icon="{dotIconSize}px"
        style:--completed-color={completedColor}
        style:--failed-color={failedColor}
      >
        <TimelineIconDefs />

        <!-- Border rails -->
        <div
          class="absolute bg-current"
          style:left="{GUTTER - RADIUS / 4}px"
          style:top="{lineTop}px"
          style:width="{RADIUS / 2}px"
          style:height="{lineBottom}px"
        ></div>
        <div
          class="absolute bg-current"
          style:left="{canvasWidth - GUTTER - RADIUS / 4}px"
          style:top="{lineTop}px"
          style:width="{RADIUS / 2}px"
          style:height="{lineBottom}px"
        ></div>

        <TimelineAxis
          x1={GUTTER - RADIUS / 4}
          x2={canvasWidth - GUTTER + RADIUS / 4}
          gutter={GUTTER}
          {timelineHeight}
          {startTime}
          {scale}
        />
        <WorkflowRow {workflow} y={ROW_HEIGHT} length={canvasWidth} />
        {#if !loading}
          <!-- Anchor's left provides the gutter offset for the layer's 0-based coords. -->
          <div class="absolute top-0" style:left="{GUTTER}px">
            <TimelineCollapsedLayer
              {scale}
              {timelineHeight}
              bandTop={layerBandTop}
              bandHeight={layerBandHeight}
              {readOnly}
              onToggle={toggleSegment}
            />
          </div>
        {/if}

        {#if eventGroupBounds?.outlineHeight}
          <div
            data-testid="event-group-row-backdrop"
            class="pointer-events-none absolute rounded-b-lg border-x-2 border-b-2 border-brand bg-alpha-indigo-30"
            style:left="{eventGroupLeft}px"
            style:top="{eventGroupBounds.outlineTop}px"
            style:width="{eventGroupWidth}px"
            style:height="{eventGroupBounds.outlineHeight}px"
          ></div>
        {/if}

        <!-- Keyed by slot index so Svelte reuses the <li>s in place; the <li>
           persists when its slot is null, only the inner row toggles.
           pointer-events-none so clicks fall through to the collapse toggles;
           event buttons opt back in with pointer-events:auto. -->
        <ul class="pointer-events-none absolute inset-0 m-0 list-none p-0">
          {#each pool as slot, slotIndex (slotIndex)}
            <li
              class="absolute left-0 right-0 top-0"
              style:display={slot ? 'block' : 'none'}
              style:height="{ROW_HEIGHT}px"
              style:contain="layout"
              style:transform={slot
                ? `translateY(${getY(slot.index) - ROW_HEIGHT / 2 + rowShiftFor(slot.index)}px)`
                : undefined}
            >
              {#if slot}
                <TimelineGraphRow
                  group={materializeGroup(slot.lazy)}
                  eventCount={slot.lazy.eventCount}
                  {canvasWidth}
                  project={projectX}
                  {readOnly}
                  expanded={slot.lazy.id === selectedEventGroup?.id}
                  onSelect={selectGroup}
                />
              {/if}
            </li>
          {/each}
        </ul>

        {#if selectedEventGroup && eventGroupBounds}
          {@const eventGroupDuration = formatDistanceAbbreviated({
            start: selectedEventGroup.initialEvent.eventTime,
            end: selectedEventGroup.isPending
              ? endTime
              : selectedEventGroup.lastEvent.eventTime,
            includeMilliseconds: true,
          })}
          <div
            data-testid="selected-event-group-header"
            bind:this={eventGroupHeaderEl}
            class="absolute z-10 box-content flex min-w-0 items-start justify-between rounded-t-lg border-2 border-b-0 border-brand bg-surface-secondary text-sm"
            style:left="{eventGroupLeft}px"
            style:top="{eventGroupBounds.headerTop}px"
            style:width="{eventGroupWidth - 2 * EVENT_GROUP_BORDER_WIDTH}px"
            style:min-height="{EVENT_GROUP_HEADER_MIN_HEIGHT}px"
          >
            <div
              class="flex min-h-8 min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1 px-2 py-1"
            >
              <PayloadSummary
                value={selectedEventGroup.eventGroupLabel.label}
                fallback={selectedEventGroup.displayName}
                class="min-w-0 max-w-full whitespace-normal break-words"
              />
              {#if eventGroupDuration}
                <span
                  data-testid="selected-event-group-duration"
                  class="flex shrink-0 items-center gap-1"
                >
                  <IconClock />
                  {eventGroupDuration}
                </span>
              {/if}
              {#each eventGroupStatusBadges as badge (badge.key)}
                <Badge
                  text={badge.label}
                  colorScheme={badge.colorScheme}
                  class="shrink-0"
                />
              {/each}
              <span class="shrink-0 text-secondary">
                {translate('workflows.event-group-event-count', {
                  count: selectedEventGroup.eventCount,
                })}
              </span>
            </div>
            <Button
              data-testid="close-event-group"
              colorScheme="ghost"
              size="xs"
              class="m-1"
              TrailingIcon={IconClose}
              onclick={closeEventGroup}
            >
              {translate('common.close')}
            </Button>
          </div>
        {/if}

        {#if loading && pendingGroupCount > 0}
          {@const rectY = getPendingBlockY({
            descStart,
            filteredGroupsLength: filteredLazyGroups.length,
            reverseSort,
          })}
          {@const rectH = pendingGroupCount * ROW_HEIGHT + RADIUS}
          <div
            class="absolute animate-pulse rounded bg-surface-tertiary"
            style:left="{GUTTER}px"
            style:top="{rectY}px"
            style:width="{canvasWidth - GUTTER * 2}px"
            style:height="{rectH}px"
          ></div>
        {/if}

        <!-- Last child so it paints above rows; onHeight feeds shiftFor. -->
        {#if !readOnly && activeGroup}
          {@const panelY =
            getY(activeIdx) + eventGroupShiftFor(activeIdx) + 1.33 * RADIUS}
          <GroupDetailsRow
            y={panelY}
            group={activeGroup}
            {canvasWidth}
            {workflowExecutionIdentity}
            {workflow}
            {activityActions}
            onClose={closeGroup}
            {endTime}
            onHeight={(height) => {
              panelHeight = height;
            }}
          />
        {/if}
      </div>
    {/snippet}
  </EndTimeInterval>
</div>

<style lang="postcss">
  /* color drives currentColor for the rails, axis, grid lines, tick labels and
     fallback row labels, so it must be theme-aware (white only reads on dark). */
  .canvas {
    position: relative;
    margin-top: -1rem;
    color: var(--color-content-primary);
  }

  /* Connector-line styles for the row components' `.tl-line` divs; :global since
     they're in children, scoped under .canvas so they don't leak. Elements set
     geometry + --tl-line-color inline. border-radius: 9999px → pill ends. */
  .canvas :global(.tl-line) {
    border-radius: 9999px;
    background-color: var(--tl-line-color);
  }

  .canvas :global(.tl-line--square) {
    border-radius: 0;
  }

  .canvas :global(.tl-line--gradient) {
    background-image: linear-gradient(
      255deg,
      var(--completed-color) 0%,
      var(--failed-color) 100%
    );
  }

  .canvas :global(.tl-line--dashed) {
    background-color: transparent;
    background-image: repeating-linear-gradient(
      to right,
      var(--tl-line-color) 0 3px,
      transparent 3px 6px
    );
    background-size: 6px 100%;
  }

  /* Animated dashes run on a pseudo-element's transform (GPU-composited) rather
     than background-position (which forces a main-thread repaint every frame). */
  .canvas :global(.tl-line--dashed.tl-line--animate) {
    background-image: none;
    overflow: hidden;
  }

  .canvas :global(.tl-line--dashed.tl-line--animate)::after {
    content: '';
    position: absolute;
    inset: 0 -6px 0 0;
    background-image: repeating-linear-gradient(
      to right,
      var(--tl-line-color) 0 3px,
      transparent 3px 6px
    );
    background-size: 6px 100%;
    animation: tl-line-dash 1.8s linear infinite;
    will-change: transform;
  }

  @keyframes tl-line-dash {
    to {
      transform: translateX(-6px);
    }
  }
</style>
