<script lang="ts">
  import { translate } from '$lib/i18n/translate';
  import {
    createDecodedPayload,
    type DecodedPayloadState,
  } from '$lib/runes/decoded-payload.svelte';
  import { expandWorkflowDetailsInputAndResultPayloads } from '$lib/stores/event-view';
  import { workflowRun } from '$lib/stores/workflow-run';
  import type { WorkflowEvents } from '$lib/types/events';
  import { isParsedPayload } from '$lib/utilities/decode-payload';
  import {
    getWorkflowStartedCompletedAndTaskFailedEvents,
    type WorkflowInputAndResults,
  } from '$lib/utilities/get-started-completed-and-task-failed-events';
  import { stringifyWithBigInt } from '$lib/utilities/parse-with-big-int';

  import InputAndResultsPayload from './input-and-results-payload.svelte';
  import PayloadPreview from './payload-preview.svelte';

  let { events }: { events: WorkflowEvents } = $props();

  const workflowEvents = $derived(
    getWorkflowStartedCompletedAndTaskFailedEvents(events),
  );
  const isPending = $derived(
    $workflowRun.workflow?.isRunning ||
      $workflowRun.workflow?.isPaused ||
      false,
  );
  const decodedInput = createDecodedPayload(() => workflowEvents.input);
  const decodedResults = createDecodedPayload(() => workflowEvents.results);
  const payloadDownloadFilenameData = $derived({
    workflowId: $workflowRun.workflow?.id ?? '',
    runId: $workflowRun.workflow?.runId ?? '',
  });

  function toggleExpanded() {
    void expandWorkflowDetailsInputAndResultPayloads.save(
      !$expandWorkflowDetailsInputAndResultPayloads,
    );
  }
</script>

{#snippet previewContent(
  content: WorkflowInputAndResults['results'],
  decoded: DecodedPayloadState,
  pending = false,
)}
  {#if content}
    {#if decoded.status === 'success'}
      {decoded.results
        .map(({ decodedValue }) =>
          stringifyWithBigInt(
            isParsedPayload(decodedValue) ? decodedValue.data : decodedValue,
          ),
        )
        .join(', ') || 'null'}
    {:else if decoded.status === 'error'}
      {stringifyWithBigInt(content)}
    {:else}
      {translate('common.loading')}
    {/if}
  {:else}
    {pending ? 'Results will appear upon completion.' : 'null'}
  {/if}
{/snippet}

<div
  class="grid min-w-0 grid-cols-1 gap-x-6 gap-y-1 lg:grid-cols-2"
  data-testid="input-and-result"
>
  <PayloadPreview
    title={translate('workflows.input')}
    expanded={$expandWorkflowDetailsInputAndResultPayloads}
    onToggleExpanded={toggleExpanded}
  >
    {#snippet preview()}{@render previewContent(
        workflowEvents.input,
        decodedInput.current,
      )}{/snippet}
    {#snippet children(maxHeight)}
      <InputAndResultsPayload
        disableMaximize
        maxHeight={maxHeight ?? 0}
        title={translate('workflows.input')}
        content={workflowEvents.input ?? undefined}
        decoded={decodedInput.current}
        payloadDownloadFilenameData={{
          ...payloadDownloadFilenameData,
          type: 'input',
        }}
      />
    {/snippet}
  </PayloadPreview>
  <PayloadPreview
    title={translate('workflows.result')}
    expanded={$expandWorkflowDetailsInputAndResultPayloads}
    onToggleExpanded={toggleExpanded}
  >
    {#snippet preview()}{@render previewContent(
        workflowEvents.results,
        decodedResults.current,
        isPending,
      )}{/snippet}
    {#snippet children(maxHeight)}
      <InputAndResultsPayload
        disableMaximize
        maxHeight={maxHeight ?? 0}
        title={translate('workflows.result')}
        content={workflowEvents.results ?? undefined}
        decoded={decodedResults.current}
        {isPending}
        payloadDownloadFilenameData={{
          ...payloadDownloadFilenameData,
          type: 'result',
        }}
      />
    {/snippet}
  </PayloadPreview>
</div>
