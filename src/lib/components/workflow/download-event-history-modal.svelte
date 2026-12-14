<script lang="ts">
  import Modal from '$lib/holocene/modal.svelte';
  import RadioGroup from '$lib/holocene/radio-input/radio-group.svelte';
  import RadioInput from '$lib/holocene/radio-input/radio-input.svelte';
  import { translate } from '$lib/i18n/translate';
  import { downloadEventHistorySetting } from '$lib/stores/events';
  import { exportRuns, RunExportError } from '$lib/utilities/export-runs';
  import { shortRunId } from '$lib/utilities/short-run-id';

  import WorkflowRawHistoryLink from '../workflow-raw-history-link.svelte';

  interface Props {
    open?: boolean;
    namespace: string;
    workflowId: string;
    runIds: string[];
  }

  let {
    open = $bindable(false),
    namespace,
    workflowId,
    runIds,
  }: Props = $props();

  const isRange = $derived(runIds.length > 1);

  let downloading = $state(false);
  let progress = $state<{ runNumber: number; runCount: number }>();
  let error = $state('');
  let downloadAbortController: AbortController | undefined;

  const download = async () => {
    downloadAbortController?.abort();
    const abortController = new AbortController();
    downloadAbortController = abortController;
    downloading = true;
    progress = undefined;
    error = '';

    try {
      await exportRuns({
        namespace,
        workflowId,
        runIds,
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
        downloadError instanceof RunExportError
          ? downloadError.runId
          : runIds[0];
      error = translate('workflows.download-run-range-error', {
        shortId: shortRunId(failedRunId),
      });
    } finally {
      if (downloadAbortController === abortController) {
        downloadAbortController = undefined;
        downloading = false;
        progress = undefined;
      }
    }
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
  loading={downloading}
  confirmType="primary"
  confirmText={translate('common.download')}
  cancelText={translate('common.cancel')}
  onConfirmModal={() => void download()}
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
            runCount: runIds.length,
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
      {#if isRange && progress}
        {translate('workflows.download-run-range-progress', progress)}
      {/if}
    </p>
  {/snippet}
</Modal>
