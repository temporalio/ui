<script lang="ts">
  import { translate } from '$lib/i18n/translate';
  import { IconArrowRightToLine } from '$lib/io/icon';

  import EndCap from './end-cap.svelte';

  interface Props {
    endsAtLatestRun: boolean;
    isLive: boolean;
    chainClosed: boolean;
    newerRunArrived: boolean;
    contentScrolledUnder: boolean;
    onJumpToLive: () => void;
  }

  let {
    endsAtLatestRun,
    isLive,
    chainClosed,
    newerRunArrived,
    contentScrolledUnder,
    onJumpToLive,
  }: Props = $props();

  const label = $derived(
    chainClosed
      ? translate('workflows.view-latest-run')
      : translate('workflows.jump-to-live'),
  );
  const tooltip = $derived.by(() => {
    if (!endsAtLatestRun) {
      return label;
    }
    return isLive
      ? translate('workflows.viewing-live')
      : translate('workflows.viewing-latest-run');
  });

  const jumpToLive = () => {
    if (endsAtLatestRun) {
      return;
    }
    onJumpToLive();
  };
</script>

<EndCap
  side="end"
  {contentScrolledUnder}
  {tooltip}
  {label}
  disabled={endsAtLatestRun}
  onclick={jumpToLive}
>
  <IconArrowRightToLine />
  {#if newerRunArrived}
    <span
      class="absolute right-1 top-1 size-2 rounded-full bg-interactive-primary motion-safe:animate-pulse"
      data-testid="newer-run-indicator"
    ></span>
  {/if}
</EndCap>
