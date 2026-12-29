<script lang="ts">
  import { twMerge } from 'tailwind-merge';

  import { getCategoryStrokeColor } from '$lib/components/lines-and-dots/colors';
  import type { I18nKey } from '$lib/i18n';
  import { translate } from '$lib/i18n/translate';
  import {
    type IconComponent,
    IconExclamationCircle,
    IconRetry,
  } from '$lib/io/icon';
  import type { RunCounts } from '$lib/models/event-history/run-counts';

  import { nonZeroCountDisplays } from './run-count-displays';

  interface Props {
    counts: RunCounts;
    suffix: string;
    variant?: 'card' | 'heading';
  }

  let { counts, suffix, variant = 'card' }: Props = $props();

  const isHeading = $derived(variant === 'heading');
  const succeeded = $derived(isHeading ? counts.succeeded : 0);
  const categoryDisplays = $derived(nonZeroCountDisplays(counts));

  type Outcome = {
    key: string;
    count: number;
    label: I18nKey;
    class: string;
    Icon?: IconComponent;
  };

  const outcomes = $derived(
    (
      [
        {
          key: 'succeeded',
          count: succeeded,
          label: 'workflows.run-count-succeeded',
          class: 'text-static-success',
        },
        {
          key: 'failed',
          count: counts.failed,
          label: 'workflows.run-count-failed',
          class: 'text-static-danger',
          Icon: IconExclamationCircle,
        },
        {
          key: 'retried',
          count: counts.retried,
          label: 'workflows.run-count-retried',
          class: 'text-static-warning',
          Icon: IconRetry,
        },
      ] satisfies Outcome[]
    ).filter((outcome) => outcome.count > 0),
  );
  const hasOutcomes = $derived(outcomes.length > 0);
</script>

<span
  class={twMerge(
    'flex min-w-0 items-center gap-2 text-xs tabular-nums text-secondary',
    isHeading && 'flex-wrap gap-x-3 text-sm',
  )}
>
  {#each categoryDisplays as { key, Icon, category } (key)}
    <span class="flex items-center gap-0.5">
      <span class="flex text-sm" style:color={getCategoryStrokeColor(category)}
        ><Icon /></span
      >{counts[key]}{suffix}
    </span>
  {/each}
  {#if isHeading && hasOutcomes && categoryDisplays.length}
    <span aria-hidden="true" class="h-4 border-l border-secondary"></span>
  {/if}
  {#if hasOutcomes}
    <span
      class={twMerge(
        'flex shrink-0 items-center gap-2',
        isHeading ? 'font-medium' : 'ml-auto pl-2',
      )}
    >
      {#each outcomes as { key, count, label, class: outcomeClass, Icon } (key)}
        {@const text = translate(label, { count, suffix })}
        {#if !isHeading && Icon}
          <span class="flex items-center gap-0.5" title={text}>
            <span class={['flex text-sm', outcomeClass]}><Icon /></span
            >{count}{suffix}
          </span>
        {:else}
          <span class={outcomeClass}>{text}</span>
        {/if}
      {/each}
    </span>
  {/if}
</span>
