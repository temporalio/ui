<script lang="ts">
  import PayloadCodeBlock, {
    type PayloadDownloadFilenameData,
  } from '$lib/components/payload/payload-code-block.svelte';
  import CodeBlock from '$lib/holocene/code-block.svelte';
  import type { DecodedPayloadState } from '$lib/runes/decoded-payload.svelte';
  import { systemNexusInputRenderer } from '$lib/system-nexus-endpoints';
  import type { Payload, Payloads } from '$lib/types';
  import { isRawPayload } from '$lib/utilities/decode-payload';
  import type { CompletionEventAttributes } from '$lib/utilities/get-started-completed-and-task-failed-events';

  type Props = {
    title: string;
    maxHeight?: number;
    disableMaximize?: boolean;
    content?: Payloads | CompletionEventAttributes | Payload;
    isPending?: boolean;
    decoded?: DecodedPayloadState;
    payloadDownloadFilenameData: PayloadDownloadFilenameData;
  };
  let {
    title,
    maxHeight = 300,
    disableMaximize = false,
    content,
    isPending = false,
    decoded,
    payloadDownloadFilenameData,
  }: Props = $props();

  const NexusInputRenderer = $derived(
    isRawPayload(content) ? systemNexusInputRenderer(content as Payload) : null,
  );
</script>

<div class="flex w-full grow flex-col gap-2">
  {#if content && NexusInputRenderer}
    <NexusInputRenderer
      payload={content as Payload}
      {maxHeight}
      {disableMaximize}
    />
  {:else if content}
    <PayloadCodeBlock
      {disableMaximize}
      {maxHeight}
      value={content}
      {decoded}
      label={title}
      filenameData={payloadDownloadFilenameData}
    />
  {:else}
    <CodeBlock
      content={isPending ? 'Results will appear upon completion.' : 'null'}
      label={title}
      language="text"
      copyable={false}
      {disableMaximize}
      {maxHeight}
    />
  {/if}
</div>
