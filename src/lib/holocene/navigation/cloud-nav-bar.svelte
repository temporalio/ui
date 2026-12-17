<script lang="ts">
  import type { Snippet } from 'svelte';
  import { twMerge as merge } from 'tailwind-merge';

  import Logo from '$lib/holocene/logo.svelte';
  import { translate } from '$lib/i18n/translate';
  import {
    IconArrowLeft,
    IconArrowSquareCaretLeft,
    IconArrowSquareCaretRight,
  } from '$lib/io/icon';
  import { basePath } from '$lib/utilities/resolve-path';

  interface Props {
    version: string;
    navOpen: boolean;
    subtitle?: string;
    subtitleHref?: string;
    children?: Snippet;
    bottom?: Snippet;
    ontoggle: () => void;
  }

  let {
    version,
    navOpen,
    subtitle,
    subtitleHref,
    children,
    bottom,
    ontoggle,
  }: Props = $props();
</script>

<div
  class="flex min-h-7 items-center justify-between gap-2 pb-2 group-data-[nav=closed]:justify-center"
>
  <div
    class="flex flex-row items-center justify-start group-data-[nav=closed]:hidden"
  >
    {#if subtitle === 'Cloud'}
      <a href={basePath() || '/'} class="flex items-center text-inherit">
        <Logo height={24} width={24} class="m-1" />
      </a>
    {/if}
    {#if subtitle}
      {#if subtitleHref}
        <a
          href={subtitleHref}
          class="inline-flex items-center rounded hover:bg-surface-overlay-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-interactive-primary"
        >
          <IconArrowLeft
            title="Project Namespaces"
            class="m-1.5 text-primary group-data-[nav=closed]:hidden"
          />
          <h2
            class={merge(
              'mb-0 hidden whitespace-nowrap px-1 pr-2 font-sans font-medium not-italic text-primary underline hover:text-primary group-data-[nav=open]:block',
              subtitle === 'Cloud' ? 'text-2xl' : 'text-xs underline-offset-2',
            )}
          >
            {subtitle}
          </h2>
        </a>
      {:else}
        <h2
          class={merge(
            'mb-0 hidden whitespace-nowrap pl-2 font-sans font-medium not-italic text-primary group-data-[nav=open]:block',
            subtitle === 'Cloud' ? 'pl-1 text-base' : 'text-xs',
          )}
        >
          {subtitle}
        </h2>
      {/if}
    {/if}
  </div>
  <button
    title={navOpen ? 'Collapse Navigation' : 'Expand Navigation'}
    class="flex size-6 shrink-0 items-center justify-center rounded text-secondary transition-[opacity,transform] hover:bg-surface-overlay-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-interactive-primary"
    onclick={ontoggle}
  >
    {#if navOpen}
      <IconArrowSquareCaretLeft />
    {:else}
      <IconArrowSquareCaretRight />
    {/if}
  </button>
</div>
<div role="list">
  {#if children}
    {@render children()}
  {/if}
</div>
<div class="self-end">
  {#if bottom}
    {@render bottom()}
  {/if}
  <div
    class="self-center justify-self-center py-3 text-center text-[0.6rem] text-secondary"
  >
    <span class="sr-only">{translate('common.version')}</span>
    {version}
  </div>
</div>
