<script lang="ts">
  import { translate } from '$lib/i18n/translate';
  import { isWorkflowDelayed } from '$lib/utilities/delayed-workflows';
  import { getWorkflowStatusLabel } from '$lib/utilities/get-workflow-status-label';
  import { shortRunId } from '$lib/utilities/short-run-id';

  import { dotColors, strokeColor } from '../../colors';
  import { GUTTER, RADIUS, ROW_HEIGHT } from '../constants';
  import { getRunSegments } from './run-segments';
  import type { RunHeaderPlacement } from '../layout/timeline-layout';
  import { dotBox, lineBox } from '../primitives';
  import type { TimelineRun } from '../rows/timeline-run';
  import type { TimelineScale } from '../scale/timeline-scale.svelte';

  import RunHeading from './run-heading.svelte';

  interface Props {
    runs: readonly TimelineRun[];
    scale: TimelineScale;
    widthPx: number;
    headers: readonly RunHeaderPlacement[];
  }

  let { runs, scale, widthPx, headers }: Props = $props();

  const centerY = ROW_HEIGHT / 2;
  const railInset = RADIUS / 4;
  const showRunLabels = $derived(runs.length > 1);

  const headerByRunId = $derived(
    new Map(headers.map((header) => [header.runId, header])),
  );

  const segments = $derived(
    getRunSegments(runs, scale, widthPx).flatMap((segment) => {
      const header = showRunLabels
        ? headerByRunId.get(segment.runId)
        : headers[0];
      if (!header) {
        return [];
      }
      const { workflow } = segment;
      const start = GUTTER + segment.startPx;
      const end = GUTTER + segment.endPx;
      const status = getWorkflowStatusLabel(workflow.status);
      return {
        ...segment,
        y: header.y,
        headingTop: header.headingTop,
        isTopHeading: header === headers[0],
        start,
        end,
        lineBounds: lineBox([start, centerY], [end, centerY]),
        color: strokeColor({
          status: workflow.status,
          delayed: isWorkflowDelayed(workflow),
        }),
        colors: dotColors(workflow.status),
        accessibleName: showRunLabels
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
  {#if showRunLabels && segment.headingTop !== null}
    <RunHeading
      runId={segment.runId}
      left={GUTTER + railInset}
      width={widthPx - 2 * railInset}
      top={segment.headingTop}
      showTopBorder={!segment.isTopHeading}
    />
  {/if}
  <!-- Informational bar, not interactive → role="img"; pointer-events-none keeps
     the collapse toggles below clickable. -->
  <div
    role="img"
    aria-label={segment.accessibleName}
    data-testid="workflow-row-segment"
    class="pointer-events-none absolute inset-x-0 outline-none"
    style:top="{segment.y - centerY}px"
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
