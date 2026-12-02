<!-- PROTOTYPE (throwaway, do not merge) -->
<script lang="ts">
  import type { Placement } from '@floating-ui/dom';
  import type { Snippet } from 'svelte';

  import { getStyling } from './context';

  import { TooltipState } from './tooltip-state.svelte';

  type Props = {
    content: string;
    label?: string;
    placement?: Placement;
    child: Snippet<[{ props: Record<string | symbol, unknown> }]>;
  };

  let { content, label, placement, child }: Props = $props();

  const id = $props.id();
  const styling = getStyling();
  const tooltip = new TooltipState(() => ({
    id,
    label: label ?? `tooltip "${content}"`,
    placement,
  }));
</script>

{@render child({ props: tooltip.getTriggerProps() })}
<div {...tooltip.getFloatingProps({ class: styling().classes.tooltip })}>
  {content}
</div>
