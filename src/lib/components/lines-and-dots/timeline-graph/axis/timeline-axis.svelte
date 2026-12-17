<script lang="ts">
  import type { Timestamp } from '$lib/types';
  import { validTimeToDate } from '$lib/utilities/format-time';

  import { RADIUS } from '../constants';
  import { formatAxisLabel, getAxisTicks } from './axis-ticks';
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

  const MIN_TICK_SPACING_PX = 60;

  const distance = $derived(x2 - x1);
  const originMs = $derived(validTimeToDate(startTime).getTime());
  const axisTicks = $derived(
    getAxisTicks(scale.segments, originMs, MIN_TICK_SPACING_PX),
  );
  const labelUnit = $derived({
    stepMs: axisTicks.stepMs,
    maxOffsetMs: axisTicks.ticks.at(-1)?.offsetMs ?? 0,
  });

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

{#each axisTicks.ticks as tick (tick.offsetMs)}
  {@const tickX = gutter + tick.px}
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
    {formatAxisLabel(tick.offsetMs, labelUnit)}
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
