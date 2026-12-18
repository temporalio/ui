<script lang="ts">
  import { translate } from '$lib/i18n/translate';

  import { RUN_HEADING_HEIGHT } from '../constants';

  interface Props {
    runId: string;
    left: number;
    width: number;
    top: number;
    showTopBorder: boolean;
  }

  let { runId, left, width, top, showTopBorder }: Props = $props();
</script>

<div
  data-testid="run-heading"
  class="pointer-events-none absolute flex items-center border-secondary bg-surface-tertiary px-2 text-xs leading-none"
  class:border-t={showTopBorder}
  style:left="{left}px"
  style:width="{width}px"
  style:top="{top}px"
  style:height="{RUN_HEADING_HEIGHT}px"
>
  <span class="min-w-0 truncate">
    {translate('workflows.run-row-label', { runId })}
  </span>
</div>
