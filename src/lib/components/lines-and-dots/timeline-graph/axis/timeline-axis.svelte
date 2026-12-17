<script lang="ts">
  import type { Timestamp } from '$lib/types';
  import { formatDistanceAbbreviated } from '$lib/utilities/format-time';

  import { RADIUS } from '../constants';
  import type { TimelineScale } from '../scale/timeline-scale.svelte';

  type Props = {
    x1: number;
    x2: number;
    gutter: number;
    timelineHeight: number;
    startTime: string | Timestamp;
    scale: TimelineScale;
  };
  let {
    x1 = 0,
    x2 = 1000,
    gutter = 0,
    timelineHeight = 1000,
    startTime,
    scale,
  }: Props = $props();

  const TARGET_TICK_PX = 60;
  const MIN_TICKS = 2;
  const MAX_TICKS = 40;

  const distance = $derived(x2 - x1);
  const tickCount = $derived(
    Math.min(
      MAX_TICKS,
      Math.max(MIN_TICKS, Math.round(distance / TARGET_TICK_PX)),
    ),
  );
  const tickDistance = $derived(distance / tickCount);

  // Every expanded segment shares one ms-per-px rate; collapsed segments get a
  // fixed width, so the whole range's average would overstate the tick step.
  const expandedSegment = $derived(
    scale.segments.find(
      (segment) => !segment.isCollapsed && segment.endPx > segment.startPx,
    ),
  );
  const msPerPx = $derived(
    expandedSegment
      ? (expandedSegment.endTimeMs - expandedSegment.startTimeMs) /
          (expandedSegment.endPx - expandedSegment.startPx)
      : (scale.unproject(x2 - gutter) - scale.unproject(x1 - gutter)) /
          distance,
  );
  const includeMilliseconds = $derived(msPerPx * tickDistance < 1000);

  // Skip ticks inside collapsed segments — they'd show misleading labels and
  // collide with the collapse marker.
  const collapsedRanges = $derived(
    scale.segments
      .filter((segment) => segment.isCollapsed)
      .map((segment) => ({
        startX: gutter + segment.startPx,
        endX: gutter + segment.endPx,
      })),
  );

  const isInsideCollapsed = (x: number): boolean =>
    collapsedRanges.some((range) => x >= range.startX && x <= range.endX);

  // Tick x positions (skip i=0, the rail; skip any inside a collapsed range).
  const ticks = $derived(
    Array.from({ length: tickCount }, (_, i) => x1 + i * tickDistance).filter(
      (x, i) => i !== 0 && !isInsideCollapsed(x),
    ),
  );

  const baselineWidth = RADIUS / 2;
</script>

<!-- baseline -->
<div
  class="baseline"
  style:left="{x1}px"
  style:top="{timelineHeight - baselineWidth / 2}px"
  style:width="{distance}px"
  style:height="{baselineWidth}px"
></div>

{#each ticks as tickX (tickX)}
  <div
    class="grid-line top-0"
    style:left="{tickX}px"
    style:height="{timelineHeight}px"
  ></div>
  <div
    class="tick-label"
    style:left="{tickX}px"
    style:top="{timelineHeight + RADIUS}px"
  >
    {formatDistanceAbbreviated({
      start: startTime,
      end: new Date(scale.unproject(tickX - gutter)),
      includeMilliseconds,
    })}
  </div>
{/each}

<style lang="postcss">
  .baseline {
    position: absolute;
    background: currentColor;
  }

  .grid-line {
    position: absolute;
    width: 1px;
    opacity: 0.3;

    /* Solid fill, not a dashed border or gradient: the timeline can be tens of
       thousands of px tall. A dashed border makes Chromium rasterize thousands
       of dash segments (huge GPU textures → jank); a gradient fill exceeds
       WebKit's backing-store height and vanishes in Safari. A solid fill is
       cheap and renders at any height in both. */
    background: var(--color-content-primary);
  }

  .tick-label {
    position: absolute;
    font-size: 12px;
    line-height: 1;
    white-space: nowrap;
    transform: rotate(45deg);
    transform-origin: left center;
    pointer-events: none;
  }
</style>
