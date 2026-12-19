<script lang="ts">
  import Link from '$lib/holocene/link.svelte';
  import Modal from '$lib/holocene/modal.svelte';
  import RadioGroup from '$lib/holocene/radio-input/radio-group.svelte';
  import RadioInput from '$lib/holocene/radio-input/radio-input.svelte';
  import { translate } from '$lib/i18n/translate';
  import { IconExternalLinkOptical } from '$lib/io/icon';
  import { isCloud } from '$lib/stores/advanced-visibility';
  import { downloadEventHistorySetting } from '$lib/stores/events';
  import { toaster } from '$lib/stores/toaster';
  import { exportRuns, RunExportError } from '$lib/utilities/export-runs';
  import { routeForEventHistory } from '$lib/utilities/route-for';
  import { shortRunId } from '$lib/utilities/short-run-id';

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

  const download = async () => {
    downloading = true;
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
      });
      open = false;
    } catch (downloadError) {
      const failedRunId =
        downloadError instanceof RunExportError
          ? downloadError.runId
          : runIds[0];
      const message = translate('workflows.download-run-range-error', {
        shortId: shortRunId(failedRunId),
      });
      if (!open) {
        toaster.push({ variant: 'error', message });
        return;
      }
      error = message;
    } finally {
      downloading = false;
      progress = undefined;
    }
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
      {#if !isRange && !$isCloud}
        <Link
          LeadingIcon={IconExternalLinkOptical}
          class="self-start whitespace-nowrap"
          href="{routeForEventHistory({
            namespace,
            workflow: workflowId,
            run: runIds[0],
          })}.json"
          newTab
          data-testid="view-raw-event-history"
        >
          {translate('events.view-raw-history')}
        </Link>
      {/if}
    </div>
    <p role="status" class="text-sm text-secondary">
      {#if isRange && progress}
        {translate('workflows.download-run-range-progress', progress)}
      {/if}
    </p>
  {/snippet}
</Modal>
