<script lang="ts">
  import { translate } from '$lib/i18n/translate';
  import { IconChevronLeft } from '$lib/io/icon';

  import { getPreviousRunId, isSameRange, type RunRange } from '../run-range';
  import type { WorkflowExecutionChain } from '../workflow-execution-chain.svelte';

  import EndCap from './end-cap.svelte';

  interface Props {
    chain: WorkflowExecutionChain;
    range: RunRange;
    contentScrolledUnder: boolean;
    loadOlderRuns: (onRunAdded: (runId: string) => void) => Promise<void>;
    onSelect: (runId: string, options: { extend: boolean }) => void;
  }

  let { chain, range, contentScrolledUnder, loadOlderRuns, onSelect }: Props =
    $props();

  const previousLoadedRunId = $derived(
    getPreviousRunId(
      range,
      chain.runs.map((run) => run.runId),
    ),
  );
  const rangeStartsAtOldestLoaded = $derived(
    chain.runs[0]?.runId === range.oldestRunId,
  );

  const button = $derived.by(() => {
    if (previousLoadedRunId) {
      return {
        disabled: false,
        tooltip: translate('workflows.view-previous-run'),
      };
    }
    if (!rangeStartsAtOldestLoaded) {
      return {
        disabled: true,
        tooltip: translate('workflows.view-previous-run'),
      };
    }
    if (chain.boundary === 'chainStart') {
      return { disabled: true, tooltip: translate('workflows.start-of-chain') };
    }
    if (chain.boundary === 'retention') {
      return { disabled: true, tooltip: translate('workflows.past-retention') };
    }
    if (chain.failedOlderRunId) {
      return {
        disabled: true,
        tooltip: translate('workflows.older-run-load-failed'),
      };
    }
    return {
      disabled: chain.walking,
      tooltip: translate('workflows.view-previous-run'),
    };
  });

  const selectPreviousRun = async (event: MouseEvent) => {
    if (button.disabled) {
      return;
    }
    const options = { extend: event.shiftKey };
    if (previousLoadedRunId) {
      onSelect(previousLoadedRunId, options);
      return;
    }
    const rangeWhenClicked = range;
    let previousRunSelected = false;
    await loadOlderRuns((runId) => {
      if (previousRunSelected || !isSameRange(range, rangeWhenClicked)) {
        return;
      }
      previousRunSelected = true;
      onSelect(runId, options);
    });
  };
</script>

<EndCap
  side="start"
  {contentScrolledUnder}
  tooltip={button.tooltip}
  label={translate('workflows.view-previous-run')}
  disabled={button.disabled}
  busy={chain.walking && rangeStartsAtOldestLoaded}
  onclick={selectPreviousRun}
>
  <IconChevronLeft />
</EndCap>
