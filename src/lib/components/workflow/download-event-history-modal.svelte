<script lang="ts">
  import Modal from '$lib/holocene/modal.svelte';
  import RadioGroup from '$lib/holocene/radio-input/radio-group.svelte';
  import RadioInput from '$lib/holocene/radio-input/radio-input.svelte';
  import { translate } from '$lib/i18n/translate';
  import { downloadEventHistorySetting } from '$lib/stores/events';
  import { exportHistory } from '$lib/utilities/export-history';
  import {
    exportRunRange,
    RunRangeExportError,
  } from '$lib/workflow-execution-chain/export-run-range';
  import { shortRunId } from '$lib/workflow-execution-chain/run-strip/run-display';

  import WorkflowRawHistoryLink from '../workflow-raw-history-link.svelte';

  interface Props {
    open?: boolean;
    namespace: string;
    workflowId: string;
    runId: string;
    runIds?: string[];
  }

  let {
    open = $bindable(false),
    namespace,
    workflowId,
    runId,
    runIds,
  }: Props = $props();

  const exportRunIds = $derived(runIds ?? [runId]);
  const isRange = $derived(exportRunIds.length > 1);

  let progress = $state<{ runNumber: number; runCount: number }>();
  let error = $state('');
  let downloadAbortController: AbortController | undefined;

  const downloadRunRange = async () => {
    downloadAbortController?.abort();
    const abortController = new AbortController();
    downloadAbortController = abortController;
    error = '';

    try {
      await exportRunRange({
        namespace,
        workflowId,
        runIds: exportRunIds,
        decodeSetting: $downloadEventHistorySetting,
        onProgress: (runNumber, runCount) => {
          progress = { runNumber, runCount };
        },
        signal: abortController.signal,
      });
      if (!abortController.signal.aborted) {
        open = false;
      }
    } catch (downloadError) {
      if (abortController.signal.aborted) {
        return;
      }
      const failedRunId =
        downloadError instanceof RunRangeExportError
          ? downloadError.runId
          : exportRunIds[0];
      error = translate('workflows.download-run-range-error', {
        shortId: shortRunId(failedRunId),
      });
    } finally {
      if (downloadAbortController === abortController) {
        downloadAbortController = undefined;
        progress = undefined;
      }
    }
  };

  const onDownloadClick = () => {
    if (isRange) {
      void downloadRunRange();
      return;
    }

    open = false;
    exportHistory({
      namespace,
      workflowId,
      runId,
      decodeSetting: $downloadEventHistorySetting,
    });
  };

  const onCancel = () => {
    downloadAbortController?.abort();
    open = false;
  };
</script>

<Modal
  id="download-history"
  large
  bind:open
  bind:error
  loading={progress !== undefined}
  confirmType="primary"
  confirmText={translate('common.download')}
  cancelText={translate('common.cancel')}
  onConfirmModal={() => onDownloadClick()}
  onCancelModal={onCancel}
>
  {#snippet titleSnippet()}
    <h3>
      {translate('common.download-event-history-json')}
    </h3>
  {/snippet}
  {#snippet content()}
    <div class="flex flex-col gap-4">
      {#if isRange}
        <p>
          {translate('workflows.download-run-range-description', {
            runCount: exportRunIds.length,
          })}
        </p>
      {/if}
      <RadioGroup
        group={downloadEventHistorySetting}
        name="decode-setting"
        class="h-auto overflow-auto"
      >
        <RadioInput
          id="use-encoded-setting"
          data-testid="use-encoded-setting-input"
          value="encoded"
          label={translate('events.encoded')}
          description={translate('events.encoded-description')}
        />
        <RadioInput
          id="use-decoded-setting"
          data-testid="use-decoded-setting-input"
          value="decoded"
          label={translate('events.decoded')}
          description={translate('events.decoded-description')}
        />
        <RadioInput
          id="use-readable-setting"
          data-testid="use-readable-setting-input"
          value="readable"
          label={translate('events.readable')}
          description={translate('events.readable-description')}
        />
      </RadioGroup>

      {#if !isRange}
        <WorkflowRawHistoryLink />
      {/if}
    </div>
    <p role="status" class="text-sm text-secondary">
      {#if progress}
        {translate('workflows.download-run-range-progress', progress)}
      {/if}
    </p>
  {/snippet}
</Modal>
