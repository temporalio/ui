<script lang="ts">
  import { type Snippet, tick } from 'svelte';
  import { twMerge } from 'tailwind-merge';

  import IconButton from '$lib/holocene/icon-button.svelte';
  import { portal } from '$lib/holocene/portal/portal-action';
  import { translate } from '$lib/i18n/translate';
  import {
    IconArrowExpand,
    IconChevronDown,
    IconChevronUp,
    IconClose,
  } from '$lib/io/icon';

  const EXPANDED_MAX_HEIGHT = 320;

  let {
    title,
    preview,
    children,
    expanded,
    onToggleExpanded,
  }: {
    title: string;
    preview: Snippet;
    children: Snippet<[number?]>;
    expanded: boolean;
    onToggleExpanded: () => void;
  } = $props();

  const id = $props.id();
  let maximizeAnchor = $state<HTMLSpanElement>();
  let maximizedPanel = $state<HTMLDialogElement>();
  let maximized = $state(false);

  async function maximize() {
    maximized = true;
    await tick();
    maximizedPanel?.showModal();
  }

  async function restore() {
    maximizeAnchor?.querySelector('button')?.focus();
    await tick();
    maximized = false;
  }
</script>

<div class="flex min-w-0 flex-col gap-2">
  <div class="flex min-w-0 items-center gap-3">
    <h5 class="shrink-0 text-base font-medium">{title}</h5>
    <div
      class={twMerge(
        'flex min-w-0 flex-1 items-center justify-end',
        !expanded &&
          'rounded border border-secondary bg-surface-overlay-primary',
      )}
    >
      {#if !expanded}
        <code
          class="min-w-0 flex-1 truncate px-2 py-1.5 font-mono text-xs text-primary"
          >{@render preview()}</code
        >
      {/if}
      <IconButton
        Icon={expanded ? IconChevronUp : IconChevronDown}
        size="xs"
        class="h-8 w-8 shrink-0 text-secondary max-sm:h-11 max-sm:w-11"
        label={`${translate('common.expand')} ${title}`}
        aria-expanded={expanded}
        aria-controls={expanded ? id : undefined}
        onclick={onToggleExpanded}
      />
      <span bind:this={maximizeAnchor} class="flex shrink-0">
        <IconButton
          Icon={IconArrowExpand}
          size="xs"
          class="h-8 w-8 text-secondary max-sm:h-11 max-sm:w-11"
          label={`${translate('common.maximize')} ${title}`}
          aria-haspopup="dialog"
          aria-expanded={maximized}
          aria-controls={maximized ? `${id}-maximized` : undefined}
          onclick={maximize}
        />
      </span>
    </div>
  </div>

  {#if expanded && !maximized}
    <div {id} data-testid="expanded-payload" class="min-w-0">
      {@render children(EXPANDED_MAX_HEIGHT)}
    </div>
  {/if}
</div>

<dialog
  bind:this={maximizedPanel}
  use:portal
  id={`${id}-maximized`}
  aria-label={title}
  aria-modal="true"
  class="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-auto bg-surface-primary p-4 text-primary"
  onclose={restore}
  onclick={(event) => {
    if (event.target === maximizedPanel) {
      maximizedPanel.close();
    }
  }}
>
  {#if maximized}
    <div class="mb-3 flex items-center justify-between gap-3">
      <h5 class="text-base font-medium">{title}</h5>
      <IconButton
        Icon={IconClose}
        label={translate('common.close')}
        onclick={() => maximizedPanel?.close()}
      />
    </div>
    {@render children()}
  {/if}
</dialog>
