<script lang="ts">
  import { type Snippet, tick, untrack } from 'svelte';
  import { twMerge } from 'tailwind-merge';

  import {
    dotColors,
    getStatusStrokeColor,
  } from '$lib/components/lines-and-dots/colors';
  import { timestamp } from '$lib/components/timestamp.svelte';
  import { translate } from '$lib/i18n/translate';
  import { IconWarning } from '$lib/io/icon';
  import { materializeGroup } from '$lib/services/grouped-event-buffer';
  import type { PendingActivity } from '$lib/types/events';
  import { type ValidTime, validTimeToDate } from '$lib/utilities/format-time';
  import { getWorkflowLatestTime } from '$lib/utilities/workflow-time-skipping';

  import EndTimeInterval from '../end-time-interval.svelte';
  import {
    EVENT_GROUP_HEADER_MIN_HEIGHT,
    EVENT_GROUP_INSET,
    GUTTER,
    RADIUS,
    ROW_HEIGHT,
  } from './constants';
  import { TimelineLayout } from './layout/timeline-layout';
  import {
    assignTimelineRowPool,
    type TimelineRowSlot,
  } from './layout/timeline-row-pool';
  import {
    createVisibleBandAttachment,
    type VisibleBand,
  } from './layout/visible-band-attachment';
  import { getRunHeaders } from './run-headers/run-headers';
  import type { RowId, TimelineRow } from './source/timeline-row';
  import type { SelectedEventGroup } from './source/timeline-rows';

  import TimelineAxis from './axis/timeline-axis.svelte';
  import TimelineCollapsedLayer from './axis/timeline-collapsed-layer.svelte';
  import GroupDetailsRow from './details/group-details-row.svelte';
  import EventGroupHeader from './rows/event-group-header.svelte';
  import TimelineGraphRow from './rows/timeline-graph-row.svelte';
  import RunHeaderRow from './run-headers/run-header-row.svelte';
  import RunHeading from './run-headers/run-heading.svelte';
  import { TimelineScale } from './scale/timeline-scale.svelte';
  import { Timeline } from './scale/timeline.svelte';
  import { Viewport } from './scale/viewport.svelte';
  import type { TimelineSource } from './source/timeline-source.svelte';
  import TimelineIconDefs from './timeline-icon-defs.svelte';

  interface Props {
    source: TimelineSource;
    collapseIdleTime?: boolean;
    activityActions?: Snippet<[PendingActivity]>;
    readOnly?: boolean;
    panelHeight?: number;
    activeRowId?: RowId;
    eventGroupSelection?: SelectedEventGroup;
    onTimelineInit?: (timeline: Timeline) => void;
  }

  let {
    source,
    collapseIdleTime = false,
    activityActions,
    readOnly = false,
    panelHeight = $bindable(0),
    activeRowId = $bindable(),
    eventGroupSelection = $bindable(),
    onTimelineInit,
  }: Props = $props();

  // Filtering, sorting and segment layout need no EventGroup, so only the
  // pooled rows below materialize one.
  const rows = $derived(source.rows);
  const selectedEventGroup = $derived(source.selectedEventGroup);
  const loading = $derived(source.loading);
  const latestEventTimeMs = $derived(source.newestRun.latestEventTimeMs);
  const newestWorkflow = $derived(source.newestRun.workflow);
  const showsRunRange = $derived(source.runs.length > 1);

  const closeGroup = () => {
    panelHeight = 0;
    activeRowId = undefined;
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
      getWorkflowLatestTime(newestWorkflow, Date.now(), latestEventTimeMs),
    ),
  );

  const timeline = new Timeline({
    getSource: () => source,
    getCurrentTimeMs: () => currentTime,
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

  // Rows mounted beyond the viewport, so edge rows survive small scrolls and
  // direction reversals and are ready ahead of a fast fling.
  const OVERSCAN = 12;

  const startTime = $derived(new Date(timeline.startTimeMs).toISOString());

  const activeIdx = $derived(
    activeRowId ? rows.findIndex((row) => row.id === activeRowId) : -1,
  );

  const runEndTimeOf = (row: TimelineRow | undefined) =>
    (row && source.runOf(row)?.workflow.endTime) || undefined;

  const selectedEventGroupRunEndTime = $derived(
    source.selectedEventGroupRows
      ? runEndTimeOf(rows[source.selectedEventGroupRows.headerIndex])
      : undefined,
  );

  const activeRun = $derived(
    activeIdx >= 0 ? source.runOf(rows[activeIdx]) : undefined,
  );

  // Materialized here rather than inline in the template: a GroupRecord keeps
  // the same identity for the life of the run, so a derived over the lazy group
  // alone never invalidates and the open panel would keep the EventGroup it was
  // built with, missing later pending-metadata changes.
  const activeGroup = $derived(
    activeIdx >= 0 && rows[activeIdx]
      ? source.materializeGroup(rows[activeIdx])
      : undefined,
  );

  $effect.pre(() => {
    if (activeIdx < 0) closeGroup();
  });

  let eventGroupHeader = $state<EventGroupHeader>();
  let eventGroupHeaderHeight = $state(EVENT_GROUP_HEADER_MIN_HEIGHT);

  const layout = $derived(
    new TimelineLayout({
      rowCount: rows.length,
      runSections: source.runSections,
      showRunHeadings: showsRunRange,
      panel:
        activeIdx >= 0
          ? { rowIndex: activeIdx, height: panelHeight }
          : undefined,
      eventGroup: source.selectedEventGroupRows
        ? {
            ...source.selectedEventGroupRows,
            headerHeight: eventGroupHeaderHeight,
          }
        : undefined,
    }),
  );

  const runHeaders = $derived(
    getRunHeaders(
      source.runs,
      layout.runHeaderPlacements,
      scale,
      timelineWidth,
    ),
  );

  const timelineHeight = $derived(layout.totalHeight);
  const AXIS_LABEL_ZONE = 150;
  const svgHeight = $derived(timelineHeight + AXIS_LABEL_ZONE);

  // Rows mount only near the visible band, so the canvas can be tens of
  // thousands of pixels tall.
  let visibleBand = $state.raw<VisibleBand | null>(null);

  // Visible pixel band, used to window full-height overlays (the collapsed-idle
  // zigzag) so they don't rasterize the entire tens-of-thousands-px canvas.
  const layerBandTop = $derived(visibleBand ? visibleBand[0] : 0);
  const layerBandHeight = $derived(
    visibleBand ? visibleBand[1] - visibleBand[0] : timelineHeight,
  );

  const rowWindowBand = $derived({
    bandTop: visibleBand ? visibleBand[0] : 0,
    bandHeight: visibleBand
      ? visibleBand[1] - visibleBand[0]
      : Math.min(svgHeight, 1000),
  });

  const [windowStart, windowEnd] = $derived.by(() => {
    return layout.getWindowBounds({
      ...rowWindowBand,
      overscan: OVERSCAN,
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
      2 * OVERSCAN +
      POOL_SLACK
    );
  });

  // Reuse the prior slot object when nothing changed, or every row re-renders.
  // Version counts as changed: a lazy group's identity is stable for the whole
  // run, so identity alone would miss a group that gained an event.
  let prevSlots: (TimelineRowSlot<TimelineRow> | null)[] = [];
  const pool = $derived.by(() => {
    const slots = assignTimelineRowPool({
      groups: rows,
      poolSize,
      previousSlots: prevSlots,
      windowEnd,
      windowStart,
    });
    prevSlots = slots;
    return slots;
  });

  const selectRow = async (row: TimelineRow) => {
    if (row.kind === 'group') {
      panelHeight = 0;
      activeRowId = activeRowId === row.id ? undefined : row.id;
      return;
    }
    closeGroup();
    eventGroupSelection =
      selectedEventGroup === row.group
        ? undefined
        : { runId: row.runId, key: row.group.key };
    await tick();
    if (selectedEventGroup === row.group) {
      eventGroupHeader?.focusCloseButton();
    }
  };

  const closeEventGroup = async () => {
    const headerIndex = source.selectedEventGroupRows?.headerIndex;
    const headerRowId =
      headerIndex === undefined ? undefined : rows[headerIndex].id;
    closeGroup();
    eventGroupSelection = undefined;
    await tick();
    if (headerRowId) {
      document.getElementById(headerRowId)?.focus();
    }
  };

  // Border rails span the full timeline height so they meet the bottom axis.
  const lineTop = 0;
  const lineBottom = $derived(timelineHeight);
</script>

<div
  id="event-history-timeline-graph"
  class={twMerge(
    'relative isolate overflow-hidden rounded-lg border border-primary bg-surface-primary',
    source.hasWorkflowTaskFailedError && 'bg-surface-danger',
  )}
  style:height="{svgHeight}px"
  bind:this={containerEl}
  {@attach createVisibleBandAttachment({
    onVisibleBandChange: (band) => {
      visibleBand = band;
    },
  })}
>
  <EndTimeInterval
    workflow={newestWorkflow}
    {startTime}
    {latestEventTimeMs}
    bind:currentTime
  >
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
        {#each runHeaders as runHeader (runHeader.runId)}
          <RunHeaderRow {runHeader} showRunLabel={showsRunRange} />
        {/each}
        {#if !loading}
          <!-- Anchor's left provides the gutter offset for the layer's 0-based coords. -->
          <div class="absolute top-0" style:left="{GUTTER}px">
            <TimelineCollapsedLayer
              {scale}
              {timelineHeight}
              {runHeaders}
              bandTop={layerBandTop}
              bandHeight={layerBandHeight}
              {readOnly}
              onSegmentToggle={toggleSegment}
            />
          </div>
        {/if}

        {#each layout.runHeaderPlacements as header, headerIndex (header.runId)}
          {#if header.headingTop !== null}
            <RunHeading
              runId={header.runId}
              left={GUTTER + RADIUS / 4}
              width={timelineWidth - RADIUS / 2}
              top={header.headingTop}
              showTopBorder={headerIndex > 0}
            />
          {/if}
        {/each}

        {#if layout.eventGroupBounds?.outlineHeight}
          <div
            data-testid="event-group-row-backdrop"
            class="pointer-events-none absolute rounded-b-lg border-x-2 border-b-2 border-brand bg-alpha-indigo-30"
            style:left="{eventGroupLeft}px"
            style:top="{layout.eventGroupBounds.outlineTop}px"
            style:width="{eventGroupWidth}px"
            style:height="{layout.eventGroupBounds.outlineHeight}px"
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
                ? `translateY(${layout.getRowY(slot.index) - ROW_HEIGHT / 2}px)`
                : undefined}
            >
              {#if slot}
                <TimelineGraphRow
                  id={slot.lazy.id}
                  group={materializeGroup(slot.lazy.group)}
                  eventCount={slot.lazy.group.eventCount}
                  runEndTime={runEndTimeOf(slot.lazy)}
                  {canvasWidth}
                  project={projectX}
                  {readOnly}
                  expanded={slot.lazy.kind === 'eventGroup' &&
                    slot.lazy.group === selectedEventGroup}
                  onSelect={() => selectRow(slot.lazy)}
                />
              {/if}
            </li>
          {/each}
        </ul>

        {#if selectedEventGroup && layout.eventGroupBounds}
          <EventGroupHeader
            bind:this={eventGroupHeader}
            group={selectedEventGroup}
            left={eventGroupLeft}
            top={layout.eventGroupBounds.headerTop}
            width={eventGroupWidth}
            pendingEndTime={selectedEventGroupRunEndTime ?? endTime}
            onHeightChange={(height) => {
              eventGroupHeaderHeight = height;
            }}
            onClose={closeEventGroup}
          />
        {/if}

        {#each layout.gapBlocks as gapBlock (gapBlock.runId)}
          {#if gapBlock.kind === 'loading'}
            <div
              class="absolute animate-pulse rounded bg-surface-tertiary"
              style:left="{GUTTER}px"
              style:top="{gapBlock.top}px"
              style:width="{canvasWidth - GUTTER * 2}px"
              style:height="{gapBlock.height}px"
            ></div>
          {:else}
            <div
              class="absolute flex items-center gap-1 px-2 text-sm text-danger"
              style:left="{GUTTER}px"
              style:top="{gapBlock.top}px"
              style:width="{canvasWidth - GUTTER * 2}px"
              style:height="{gapBlock.height}px"
              data-testid="timeline-run-load-error"
            >
              <IconWarning />{translate('workflows.couldnt-load-events')}
            </div>
          {/if}
        {/each}

        <!-- Last child so it paints above rows. -->
        {#if !readOnly && activeGroup && activeRun && layout.panelTop !== null}
          <GroupDetailsRow
            y={layout.panelTop}
            group={activeGroup}
            {canvasWidth}
            workflowExecutionIdentity={activeRun.identity}
            workflow={activeRun.workflow}
            {activityActions}
            onClose={closeGroup}
            endTime={activeRun.workflow.endTime || endTime}
            onHeightChange={(height) => {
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
