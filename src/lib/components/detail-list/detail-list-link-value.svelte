<script lang="ts">
  import type { ClassNameValue } from 'tailwind-merge';

  import Link from '$lib/holocene/link.svelte';
  import { type IconComponent } from '$lib/io/icon';

  import DetailListValue from './detail-list-value.svelte';

  interface Props {
    copyable?: boolean;
    copyableText?: string;
    text: string;
    href: string;
    isBadge?: boolean;
    Icon?: IconComponent | undefined;
    class?: ClassNameValue;
  }

  let {
    copyable = false,
    text,
    copyableText = text,
    href,
    isBadge = false,
    Icon,
    class: className = '',
  }: Props = $props();
</script>

<DetailListValue class={className} {copyable} {copyableText}>
  <Link
    {href}
    class="flex w-fit flex-row items-center gap-1 truncate rounded-sm {isBadge &&
      'bg-surface-tertiary'}"
  >
    <span class="truncate">
      {text}
    </span>

    {#if Icon}
      <Icon class="shrink-0" />
    {/if}
  </Link>
</DetailListValue>
