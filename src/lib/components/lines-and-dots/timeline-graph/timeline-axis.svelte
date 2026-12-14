<script lang="ts">
  import Tooltip from '$lib/holocene/tooltip.svelte';
  import { translate } from '$lib/i18n/translate';
  import type { Timestamp } from '$lib/types';
  import { formatDistanceAbbreviated } from '$lib/utilities/format-time';
  import {
    shortRunId,
    TRANSITION_ICONS,
    TRANSITION_LABELS,
  } from '$lib/workflow-execution-chain/run-strip/run-display';

  import { RADIUS } from './constants';
  import type { RunBoundary } from './run-boundaries';

  import type { TimelineScale } from './timeline-scale.svelte';

  type Props = {
    x1: number;
    x2: number;
    gutter: number;
    timelineHeight: number;
    startTime: string | Timestamp;
    scale: TimelineScale;
    boundaries?: RunBoundary[];
  };
  let {
    x1 = 0,
    x2 = 1000,
    gutter = 0,
    timelineHeight = 1000,
    startTime,
    scale,
    boundaries = [],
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

  const startMs = $derived(scale.unproject(x1 - gutter));
  const endMs = $derived(scale.unproject(x2 - gutter));
  const includeMilliseconds = $derived((endMs - startMs) / tickCount < 1000);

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

  const BOUNDARY_ICON_HALF_PX = 10;
  const BOUNDARY_LABEL_FLIP_PX = 64;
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

{#each boundaries as boundary (boundary.runId)}
  {@const boundaryX = gutter + boundary.px}
  {@const labelBeforeLine = boundaryX > x2 - BOUNDARY_LABEL_FLIP_PX}
  <div
    class="run-boundary-line top-0"
    style:left="{boundaryX}px"
    style:height="{timelineHeight}px"
  ></div>
  <div
    data-testid="run-boundary"
    data-run-id={boundary.runId}
    class="absolute z-10 flex -translate-y-1/2 items-center gap-1"
    class:flex-row-reverse={labelBeforeLine}
    class:-translate-x-full={labelBeforeLine}
    style:left="{labelBeforeLine
      ? boundaryX + BOUNDARY_ICON_HALF_PX
      : boundaryX - BOUNDARY_ICON_HALF_PX}px"
    style:top="{timelineHeight}px"
  >
    {#if boundary.transition}
      {@const Icon = TRANSITION_ICONS[boundary.transition]}
      <Tooltip
        text={translate(TRANSITION_LABELS[boundary.transition])}
        top
        usePortal
      >
        <span
          class="flex size-5 items-center justify-center rounded-full border border-secondary bg-surface-primary text-[11px] text-tertiary shadow-sm"
          data-transition={boundary.transition}
        >
          <Icon class="rotate-45" />
        </span>
      </Tooltip>
    {:else}
      <span class="size-5"></span>
    {/if}
    <span
      class="-translate-y-3 whitespace-nowrap rounded bg-surface-primary px-1 font-mono text-[10px] leading-none text-secondary"
    >
      {shortRunId(boundary.runId)}
    </span>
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

  .run-boundary-line {
    position: absolute;
    width: 1px;
    transform: translateX(-0.5px);
    background: var(--color-content-secondary);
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
