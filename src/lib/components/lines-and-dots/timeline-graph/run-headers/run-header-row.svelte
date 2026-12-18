<script lang="ts">
  import { translate } from '$lib/i18n/translate';
  import { isWorkflowDelayed } from '$lib/utilities/delayed-workflows';
  import { getWorkflowStatusLabel } from '$lib/utilities/get-workflow-status-label';
  import { shortRunId } from '$lib/utilities/short-run-id';

  import type { RunHeader } from './run-headers';
  import { dotColors, strokeColor } from '../../colors';
  import { GUTTER, ROW_HEIGHT } from '../constants';
  import { dotBox, lineBox } from '../primitives';

  interface Props {
    runHeader: RunHeader;
    showRunLabel: boolean;
  }

  let { runHeader, showRunLabel }: Props = $props();

  const centerY = ROW_HEIGHT / 2;

  const workflow = $derived(runHeader.workflow);
  const start = $derived(GUTTER + runHeader.startPx);
  const end = $derived(GUTTER + runHeader.endPx);
  const lineBounds = $derived(lineBox([start, centerY], [end, centerY]));
  const color = $derived(
    strokeColor({
      status: workflow.status,
      delayed: isWorkflowDelayed(workflow),
    }),
  );
  const colors = $derived(dotColors(workflow.status));
  const accessibleName = $derived.by(() => {
    const status = getWorkflowStatusLabel(workflow.status);
    if (showRunLabel) {
      return translate('workflows.run-row-accessible-name', {
        workflowId: workflow.id,
        runId: shortRunId(runHeader.runId),
        status,
      });
    }
    return translate('workflows.row-accessible-name', {
      workflowId: workflow.id,
      status,
    });
  });
</script>

<!-- Informational bar, not interactive → role="img"; pointer-events-none keeps
     the collapse toggles below clickable. -->
<div
  role="img"
  aria-label={accessibleName}
  data-testid="workflow-row-segment"
  class="pointer-events-none absolute inset-x-0 outline-none"
  style:top="{runHeader.y - centerY}px"
  style:height="{ROW_HEIGHT}px"
>
  <div
    class="tl-line absolute"
    class:tl-line--dashed={workflow.isRunning}
    class:tl-line--animate={workflow.isRunning}
    style:left="{lineBounds.left}px"
    style:top="{lineBounds.top}px"
    style:width="{lineBounds.width}px"
    style:height="{lineBounds.height}px"
    style:--tl-line-color={color}
  ></div>
  {#each [start, end] as pointX, pointIndex (pointIndex)}
    {@const dotBounds = dotBox(pointX, centerY)}
    <div
      class="absolute h-[var(--dot)] w-[var(--dot)] rounded-[var(--dot-r)] border-2 border-solid"
      style:left="{dotBounds.left}px"
      style:top="{dotBounds.top}px"
      style:border-color={colors.stroke}
      style:background={colors.fill}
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
