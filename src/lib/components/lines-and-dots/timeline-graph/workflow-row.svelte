<script lang="ts">
  import { translate } from '$lib/i18n/translate';
  import { isWorkflowDelayed } from '$lib/utilities/delayed-workflows';
  import { getWorkflowStatusLabel } from '$lib/utilities/get-workflow-status-label';
  import { shortRunId } from '$lib/workflow-execution-chain/run-strip/run-display';

  import { GUTTER, ROW_HEIGHT } from './constants';
  import { dotBox, lineBox } from './primitives';
  import { getRunSegments } from './run-boundaries';
  import type { TimelineRun } from './timeline-run';
  import { dotColors, strokeColor } from '../colors';

  import type { TimelineScale } from './timeline-scale.svelte';

  interface Props {
    runs: readonly TimelineRun[];
    scale: TimelineScale;
    widthPx: number;
    y: number;
  }

  let { runs, scale, widthPx, y }: Props = $props();

  const centerY = ROW_HEIGHT / 2;

  const segments = $derived(
    getRunSegments(runs, scale, widthPx).map((segment) => {
      const { workflow } = segment;
      const start = GUTTER + segment.startPx;
      const end = GUTTER + segment.endPx;
      const status = getWorkflowStatusLabel(workflow.status);
      return {
        ...segment,
        start,
        end,
        lineBounds: lineBox([start, centerY], [end, centerY]),
        color: strokeColor({
          status: workflow.status,
          delayed: isWorkflowDelayed(workflow),
        }),
        colors: dotColors(workflow.status),
        accessibleName:
          runs.length > 1
            ? translate('workflows.run-row-accessible-name', {
                workflowId: workflow.id,
                runId: shortRunId(segment.runId),
                status,
              })
            : translate('workflows.row-accessible-name', {
                workflowId: workflow.id,
                status,
              }),
      };
    }),
  );
</script>

{#each segments as segment (segment.runId)}
  <!-- Informational bar, not interactive → role="img"; pointer-events-none keeps
     the collapse toggles below clickable. -->
  <div
    role="img"
    aria-label={segment.accessibleName}
    data-testid="workflow-row-segment"
    class="pointer-events-none absolute inset-x-0 outline-none"
    style:top="{y - centerY}px"
    style:height="{ROW_HEIGHT}px"
  >
    <div
      class="tl-line absolute"
      class:tl-line--dashed={segment.workflow.isRunning}
      class:tl-line--animate={segment.workflow.isRunning}
      style:left="{segment.lineBounds.left}px"
      style:top="{segment.lineBounds.top}px"
      style:width="{segment.lineBounds.width}px"
      style:height="{segment.lineBounds.height}px"
      style:--tl-line-color={segment.color}
    ></div>
    {#each [segment.start, segment.end] as pointX, pointIndex (pointIndex)}
      {@const dotBounds = dotBox(pointX, centerY)}
      <div
        class="absolute h-[var(--dot)] w-[var(--dot)] rounded-[var(--dot-r)] border-2 border-solid"
        style:left="{dotBounds.left}px"
        style:top="{dotBounds.top}px"
        style:border-color={segment.colors.stroke}
        style:background={segment.colors.fill}
      >
        <svg
          class="absolute left-1/2 top-1/2 h-[var(--dot-icon)] w-[var(--dot-icon)] -translate-x-1/2 -translate-y-1/2 text-black"
          viewBox="0 0 16 16"
        >
          <use href="#ti-workflow" />
        </svg>
      </div>
    {/each}
  </div>
{/each}
