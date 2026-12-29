<!--
  The setup help of a provider's Access section. It reads as content, not as a
  button: the class drops the button chrome and keeps only the chevron's hover.
  The selectors reach into Holocene Accordion's markup, so a change there can
  break this styling.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';

  import Accordion from '$lib/holocene/accordion/accordion.svelte';
  import { IconInfo } from '$lib/io/icon';

  let {
    title,
    open = $bindable(false),
    children,
  }: {
    title: string;
    open?: boolean;
    children: Snippet;
  } = $props();
</script>

<Accordion
  Icon={IconInfo}
  {title}
  bind:open
  class="rounded-lg border-0 bg-surface-secondary [&>div>button:hover>div>svg:last-child]:bg-interactive-tertiary-hover [&>div>button:hover]:bg-transparent [&>div>button>div>svg:last-child]:-m-1 [&>div>button>div>svg:last-child]:box-content [&>div>button>div>svg:last-child]:rounded [&>div>button>div>svg:last-child]:p-1 [&_h3]:text-sm"
>
  <div class="-mt-8 flex flex-col gap-3 pt-3">
    {@render children()}
  </div>
</Accordion>
