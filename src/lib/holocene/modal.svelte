<script lang="ts">
  import type { HTMLAttributes } from 'svelte/elements';

  import type { ComponentProps, Snippet } from 'svelte';
  import { twMerge as merge } from 'tailwind-merge';

  import Button from '$lib/holocene/button.svelte';
  import { IconClose } from '$lib/io/icon';

  import IconButton from './icon-button.svelte';

  interface Props extends HTMLAttributes<HTMLDialogElement> {
    cancelText: string;
    confirmDisabled?: boolean;
    confirmText: string;
    confirmType?: ComponentProps<typeof Button>['variant'];
    hideCancel?: boolean;
    hideConfirm?: boolean;
    hightlightNav?: boolean;
    id: string;
    large?: boolean;
    loading?: boolean;
    open: boolean;
    error?: string;
    class?: string;
    titleSnippet?: Snippet;
    content?: Snippet;
    footer?: Snippet;
    onCancelModal?: () => void;
    onConfirmModal?: () => void;
  }

  let {
    hideCancel = false,
    hideConfirm = false,
    confirmText,
    cancelText,
    confirmType = 'primary',
    confirmDisabled = false,
    large = false,
    loading = false,
    hightlightNav = false,
    id,
    open = $bindable(),
    error = $bindable(''),
    class: className = '',
    titleSnippet,
    content,
    footer,
    onCancelModal,
    onConfirmModal,
    ...rest
  }: Props = $props();

  let modalElement = $state<HTMLDialogElement>();
  let releaseClickGuard: (() => void) | undefined;

  // The page is no longer inert once close() runs, but the modal is still on
  // screen while it fades out. A pointer click inside the fading modal's box,
  // such as a second click on Cancel, must not reach the page under it.
  // Clicks elsewhere go through at once.
  const guardClicksWhileClosing = () => {
    releaseClickGuard?.();
    if (!modalElement) return;
    const transitions = modalElement.getAnimations();
    if (!transitions.length) return;

    const box = modalElement.getBoundingClientRect();
    const swallowClick = (event: MouseEvent) => {
      if (event.detail === 0) return;
      const inside =
        event.clientX >= box.left &&
        event.clientX <= box.right &&
        event.clientY >= box.top &&
        event.clientY <= box.bottom;
      if (!inside) return;
      event.stopPropagation();
      event.preventDefault();
    };

    window.addEventListener('click', swallowClick, true);
    const release = () => {
      window.removeEventListener('click', swallowClick, true);
      if (releaseClickGuard === release) releaseClickGuard = undefined;
    };
    releaseClickGuard = release;
    Promise.allSettled(transitions.map((t) => t.finished)).then(release);
  };

  const toggleModal = (open: boolean, modal: HTMLDialogElement | undefined) => {
    if (open) {
      releaseClickGuard?.();
      modal?.showModal();
    } else {
      modal?.close();
    }
  };

  $effect(() => {
    toggleModal(open, modalElement);
  });

  $effect(() => () => releaseClickGuard?.());

  // Escape, backdrop, the close icon, the cancel button and the parent flipping
  // `open` all end up here via the dialog's native close event.
  const handleClose = () => {
    error = '';
    guardClicksWhileClosing();
    if (!open) return; // the parent already closed us, the user did not cancel
    open = false;
    onCancelModal?.();
  };

  const confirmModal = () => {
    onConfirmModal?.();
  };

  const closeModal = () => {
    modalElement?.close();
  };

  const handleClick = (event: MouseEvent) => {
    if (event.target === modalElement) closeModal();
  };

  $effect(() => {
    if (open && modalElement) {
      modalElement.focus();
    }
  });
</script>

<svelte:window onclick={handleClick} />

<dialog
  {id}
  onclose={handleClose}
  bind:this={modalElement}
  class={merge('body', className)}
  class:large
  class:hightlightNav
  aria-modal="true"
  aria-labelledby="modal-title-{id}"
  {...rest}
>
  {#if !loading}
    <IconButton
      label={cancelText}
      Icon={IconClose}
      class="float-right m-4"
      onclick={closeModal}
    />
  {/if}
  <div id="modal-title-{id}" class="title">
    {@render titleSnippet?.()}
  </div>
  <form
    onsubmit={(event) => {
      event.preventDefault();
      confirmModal();
    }}
    method="dialog"
  >
    <div id="modal-content-{id}" class="content">
      {@render content?.()}
      <p
        class="mt-2 text-sm font-normal text-danger"
        class:hidden={!error}
        role="alert"
      >
        {error}
      </p>
    </div>

    <div class="flex items-center justify-between p-6">
      {#if footer}
        {@render footer()}
      {:else}
        <div></div>
      {/if}
      <div class="flex items-center justify-end space-x-2">
        {#if !hideCancel}
          <Button
            data-testid="cancel-modal-button"
            variant="ghost"
            disabled={loading}
            onclick={closeModal}>{cancelText}</Button
          >
        {/if}
        {#if !hideConfirm}
          <Button
            variant={confirmType}
            {loading}
            disabled={confirmDisabled || loading}
            data-testid="confirm-modal-button"
            type="submit">{confirmText}</Button
          >
        {/if}
      </div>
    </div>
  </form>
</dialog>

<style lang="postcss">
  .body {
    @apply z-50 w-full max-w-lg overflow-y-auto rounded-lg border border-tertiary bg-background-primary p-0 text-primary shadow-xl md:h-max;

    scale: 0.95;
  }

  .body::backdrop {
    @apply cursor-pointer bg-surface-overlay-neutral backdrop-blur-[8px];
  }

  .body,
  .body::backdrop {
    opacity: 0;
    transition:
      opacity 200ms ease-out,
      scale 200ms ease-out,
      overlay 200ms ease-out allow-discrete,
      display 200ms ease-out allow-discrete;
  }

  .body:not([open]) {
    @apply pointer-events-none;
  }

  .body[open],
  .body[open]::backdrop {
    opacity: 1;
  }

  .body[open] {
    scale: 1;
  }

  @starting-style {
    .body[open],
    .body[open]::backdrop {
      opacity: 0;
    }

    .body[open] {
      scale: 0.95;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .body,
    .body::backdrop {
      transition: none;
    }
  }

  .body.hightlightNav::backdrop {
    @apply left-[60px] top-[40px];
  }

  .large {
    @apply lg:max-w-3xl;
  }

  .title {
    @apply bg-background-primary px-8 pb-0 pt-8 text-2xl text-primary;
  }

  .content {
    @apply whitespace-normal p-8;
  }
</style>
